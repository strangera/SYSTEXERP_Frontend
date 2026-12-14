import { DatePipe } from '@angular/common';
import { Component, OnInit, ViewChild } from '@angular/core';
import { FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { untilDestroyed } from '@ngneat/until-destroy';
import { TranslateModule } from '@ngx-translate/core';
import { Cpm13060Service } from '@service/api/cpm/cpm13060.service';
import { DropDownListService } from '@service/utility/dropDownList.service';
import { MenubarComponent } from '@shared/components/menubar/menubar.component';
import { BasicQueryPageComponent } from '@shared/componentextends/basic-qpage/basic-query-page.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { CalendarRangeComponent } from '@shared/components/calendar-range/calendar-range.component';
import { MultiSelectComponent } from '@shared/components/multi-select/multi-select.component';
import { Column, LazyLoadEvent, createPaginationConfig, formatAmount } from '@others/component/table/table.model';
import { AccordionModule } from 'primeng/accordion';
import { ButtonModule } from 'primeng/button';
import { finalize } from 'rxjs';
import { CPM13060TableComponent } from './cpm13060-table.component';

@Component({
  selector: 'app-cpm13060',
  templateUrl: './cpm13060.component.html',
  standalone: true,
  imports: [ButtonModule, CPM13060TableComponent, CalendarRangeComponent,
    MenubarComponent, ButtonComponent, AccordionModule, FormsModule,
    ReactiveFormsModule, TranslateModule, MultiSelectComponent],
  providers: [DatePipe]
})
export class CPM13060Component extends BasicQueryPageComponent<any> implements OnInit {
  @ViewChild('reportTable') reportTable!: CPM13060TableComponent;
  pageSize = 30;
  pageIndex = 1;
  multiSortMeta = this.defaultSort();
  private defaultSort() {
    return [
      { field: 'ECR_No', order: 1 },
      { field: 'building_desc', order: 1 },
      { field: 'floor_desc', order: 1 },
      { field: 'PKG_disc_rule_name', order: 1 }
    ];
  }
  queryForm = this.formBuilder.group({
    TXN_BDATE: [new Date(), [Validators.required]],
    TXN_EDATE: [new Date(), [Validators.required]],
    PKG_disc_rule_name: [[] as string[]],
    ...createPaginationConfig(this.defaultSort()),
  });
  PKG_disc_rule_name_Options: { label: string; value: string }[] = [];
  totalRecords = 0;
  data: any[] = [];
  footerData: Record<string, number> = {};
  groupRowsBy = 'ECR_No';
  historyRequestBody: Parameters<Cpm13060Service['queryCPM13060']>[0] | null = null;
  btnLoading = false;
  btnLoading2 = false;
  columns: Column[] = [
    { field: 'building_desc', header: '館別', visible: true, showSort: false },
    { field: 'floor_desc', header: '樓層', visible: true, showSort: false },
    { field: 'ECR_No', header: '繳費機編號', visible: true, showSort: false },
    { field: 'PKG_disc_rule_name', header: '折扣規則', visible: true, showSort: false },
    { field: 'Total_Fee', header: '金額', visible: true, showSort: false, align: 'right', format: formatAmount, isSubTotal: true, isTotal: true },
    { field: 'Total_Time', header: '時數', visible: true, showSort: false, align: 'right', format: formatAmount, isSubTotal: true, isTotal: true },
    { field: 'CNT', header: '筆數', visible: true, showSort: false, align: 'right', format: formatAmount, isSubTotal: true, isTotal: true },
  ];
  constructor(public readonly cpm13060Service: Cpm13060Service,
    private readonly dropDownListService: DropDownListService,
    private readonly datePipe: DatePipe) { super(); }

  ngOnInit(): void {
    this.initializePage('CPM13060', '/CPM/CPM13060cru', this.queryForm, frm => this.onSubmit(frm));
    this.loadDropdowns();
  }
  loadDropdowns(): void {
    this.dropDownListService.queryCPM13050_RuleNameDropDownList()
      .pipe(untilDestroyed(this)).subscribe(res => {
        if (res?.Status === '0000' && res.Data) {
          this.PKG_disc_rule_name_Options = res.Data.map(item => ({ label: item.Name, value: item.No }));
        }
      });
  }
  private syncPagination(pageIndex: number, pageSize: number): void {
    this.pageIndex = pageIndex;
    this.pageSize = pageSize;
    this.multiSortMeta = this.defaultSort();
    this.queryForm.patchValue({ pageIndex, pageSize, SortBy: this.multiSortMeta });
    if (this.reportTable) {
      this.reportTable.first = (pageIndex - 1) * pageSize;
      this.reportTable.selectedPage = pageIndex;
      this.reportTable.rows = pageSize;
      this.reportTable.multiSortMeta = this.multiSortMeta;
    }
  }
  onSubmit(frm: FormGroup): void {
    if (this.loading) return;
    this.handleSubmit(frm, () => {
      this.syncPagination(1, this.reportTable?.rows || 30);
      const v = frm.getRawValue();
      this.executeQuery({
        PageSize: this.pageSize, PageIndex: 1, OrderBy: '', Offset: 0,
        SortBy: this.multiSortMeta,
        TXN_BDATE: v.TXN_BDATE ? this.datePipe.transform(v.TXN_BDATE, 'yyyy-MM-dd')! : undefined,
        TXN_EDATE: v.TXN_EDATE ? this.datePipe.transform(v.TXN_EDATE, 'yyyy-MM-dd')! : undefined,
        rule_nameList: v.PKG_disc_rule_name ?? [],
      }, true);
    });
  }
  onLazyLoad(event: LazyLoadEvent): void {
    if (!this.historyRequestBody || this.loading) return;
    const pageSize = event.pageSize || 30;
    const pageIndex = event.pageIndex || 1;
    if (pageIndex === this.historyRequestBody.PageIndex && pageSize === this.historyRequestBody.PageSize) return;
    this.syncPagination(pageIndex, pageSize);
    this.executeQuery({ ...this.historyRequestBody, PageIndex: pageIndex,
      PageSize: pageSize, Offset: (pageIndex - 1) * pageSize, SortBy: this.multiSortMeta });
  }
  private executeQuery(body: NonNullable<CPM13060Component['historyRequestBody']>, saveState = false): void {
    this.loading = true;
    this.cpm13060Service.queryCPM13060(body)
      .pipe(untilDestroyed(this), this.withLoading())
      .subscribe({
        next: res => {
          if (res?.Status !== '0000') { this.restorePage(); return; }
          const rows = res.Data?.Datas ?? [];
          const offset = ((body.PageIndex || 1) - 1) * (body.PageSize || 30);
          this.data = [...rows].sort((a, b) =>
            String(a.ECR_No ?? '').localeCompare(String(b.ECR_No ?? ''), 'zh-TW') ||
            String(a.building_desc ?? '').localeCompare(String(b.building_desc ?? ''), 'zh-TW') ||
            String(a.floor_desc ?? '').localeCompare(String(b.floor_desc ?? ''), 'zh-TW') ||
            String(a.PKG_disc_rule_name ?? '').localeCompare(String(b.PKG_disc_rule_name ?? ''), 'zh-TW')
          ).map((item, index) => ({ ...item, CNT: Number(item.CNT ?? 0),
            Total_Fee: Number(item.Total_Fee ?? 0), Total_Time: Number(item.Total_Time ?? 0),
            _rowKey: offset + index + 1 }));
          const sum = res.Data?.SumData ?? {};
          const totals: Record<string, number> = {};
          for (const [field, value] of Object.entries(sum)) {
            if (!['CNT', 'Total_Fee', 'Total_Time'].includes(field)) continue;
            if (value == null || value === '') continue;
            const numeric = Number(value);
            if (Number.isFinite(numeric)) totals[field] = numeric;
          }
          this.footerData = totals;
          this.totalRecords = Number(res.TotalCount ?? rows.length);
          this.historyRequestBody = { ...body };
          if (saveState) this.queryStateService.setQueryState(this.ProgNo, this.queryForm.getRawValue());
        },
        error: err => { this.restorePage(); console.error('CPM13060 查詢失敗', err); }
      });
  }
  private restorePage(): void {
    if (this.historyRequestBody) this.syncPagination(this.historyRequestBody.PageIndex || 1, this.historyRequestBody.PageSize || 30);
  }
  private exportBody() {
    return this.historyRequestBody ? { ...this.historyRequestBody, PageIndex: 1, Offset: 0 } : null;
  }
  onExportPDF(): void {
    const body = this.exportBody();
    if (!body) { this.messageService.warnBubble('請先執行查詢再匯出。'); return; }
    this.btnLoading = true;
    this.cpm13060Service.exportCPM13060PDF(body)
      .pipe(untilDestroyed(this), finalize(() => this.btnLoading = false))
      .subscribe({ next: res => this.downloadFile(res.body, 'pdf') });
  }
  onExportExcel(): void {
    const body = this.exportBody();
    if (!body) { this.messageService.warnBubble('請先執行查詢再匯出。'); return; }
    this.btnLoading2 = true;
    this.cpm13060Service.exportCPM13060(body)
      .pipe(untilDestroyed(this), finalize(() => this.btnLoading2 = false))
      .subscribe({ next: res => this.downloadFile(res.body, 'xlsx') });
  }
  private downloadFile(blob: Blob | null, extension: string): void {
    if (!blob || blob.size === 0) { this.messageService.warnBubble('無可匯出的資料。'); return; }
    const url = globalThis.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `APS機台抵扣報表_${this.datePipe.transform(new Date(), 'yyyy-MM-dd')}.${extension}`;
    document.body.appendChild(a);
    a.click();
    globalThis.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  }
}
