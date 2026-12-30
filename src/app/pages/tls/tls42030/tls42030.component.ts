import { AsyncPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { TLS42030Data, TLS42030QueryRequest, TLS42030Service } from '@service/api/tls/tls42030.service';
import { getSYS1000, getSYS1000Options$ } from '@service/system/sys1000.service';
import { Option } from '@service/utility/dropdown-api.model';
import { DropdownApiService } from '@service/utility/dropdown-api.service';
import { BasicQueryPageComponent } from '@shared/componentextends/basic-qpage/basic-query-page.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { CalendarComponent } from '@shared/components/calendar/calendar.component';
import { MenubarComponent } from '@shared/components/menubar/menubar.component';
import { MultiSelectComponent } from '@shared/components/multi-select/multi-select.component';
import { TableReportComponent } from '@shared/components/table-report/table-report.component';
import { formatDate, ReportColumn } from '@shared/components/table-report/table-report.model';
import { AccordionModule } from 'primeng/accordion';

@Component({
  selector: 'app-tls42030',
  templateUrl: './tls42030.component.html',
  standalone: true,
  imports: [
    MenubarComponent,
    ButtonComponent,
    AccordionModule,
    ReactiveFormsModule,
    MultiSelectComponent,
    CalendarComponent,
    TableReportComponent,
    TranslateModule,
    AsyncPipe,
  ],
})
export class TLS42030Component extends BasicQueryPageComponent<TLS42030Data> implements OnInit {
  readonly service = inject(TLS42030Service);
  private readonly dropdown = inject(DropdownApiService);
  private readonly destroyRef = inject(DestroyRef);

  queryForm = this.formBuilder.group({
    menuType: this.formBuilder.control<string[] | null>(null),
    TLT_No: this.formBuilder.control<string[] | null>(null),
    SBM_BegDate: [null as Date | null],
    SBM_EndDate: [null as Date | null],
    SBM_ClsNo: this.formBuilder.control<string[] | null>(null),
    pageSize: [1000],
    pageIndex: [1],
    SortBy: [[{ field: 'TLT_No', order: 1 }]],
  });

  totalRecords = 0;
  data: TLS42030Data[] = [];
  selectedItems: TLS42030Data[] = [];
  lastQueryBody: TLS42030QueryRequest | null = null;

  menuTypeOptions$ = getSYS1000Options$(this.systemDataService, 'SBM_Type');
  tltNoOptions = this.dropdown.queryTltTalent();
  /** 菜單分類選項：選了專櫃就只列該櫃有設的分類 */
  clsOptions = signal<Option[]>([]);
  private clsReqSeq = 0;

  columns: ReportColumn[] = [
    { field: 'SBM_Type', header: '菜單類別', format: value => getSYS1000('SBM_Type', value) },
    { field: 'TLT_No', header: '專櫃編號' },
    { field: 'TLT_Name', header: '專櫃名稱' },
    { field: 'SBM_BegDate', header: '起始日期', format: formatDate },
    { field: 'SBM_EndDate', header: '結束日期', format: formatDate },
    { field: 'SBM_BtnNo', header: '按鍵序號' },
    { field: 'SBM_ClsNo', header: '分類代碼' },
    { field: 'SBM_ClsName', header: '分類名稱' },
    { field: 'ProductCount', header: '商品筆數' },
  ];

  ngOnInit(): void {
    this.initializePage('TLS42030', 'tls/tls42030cru', this.queryForm, (form) => this.onSubmit(form));
    this.loadClsOptions(this.queryForm.controls.TLT_No.value);
    this.queryForm.controls.TLT_No.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(tltNo => this.loadClsOptions(tltNo));
  }

  private loadClsOptions(tltNo: string[] | null): void {
    const seq = ++this.clsReqSeq;
    this.service.queryClsDropDown(tltNo?.length ? tltNo : null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(res => {
        if (seq !== this.clsReqSeq) return; // 快速切換專櫃時只採用最後一次的回應
        const options = (res.Data ?? []).map(o => ({ label: `${o.SBM_ClsNo} ${o.SBM_ClsName}`, value: o.SBM_ClsNo }));
        this.clsOptions.set(options);
        // 換專櫃後，已選但不在新選項內的分類拿掉
        const selected = this.queryForm.controls.SBM_ClsNo.value;
        if (selected?.length) {
          const kept = selected.filter(v => options.some(o => o.value === v));
          if (kept.length !== selected.length) this.queryForm.controls.SBM_ClsNo.setValue(kept.length ? kept : null);
        }
      });
  }

  onSubmit(frm: FormGroup): void {
    this.handleSubmit(frm, () => {
      const body = frm.getRawValue() as TLS42030QueryRequest;
      this.service.queryTLS42030(body).pipe(
        this.withLoading(),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe(res => {
        this.data = res.Data ?? [];
        this.totalRecords = res.TotalCount;
        this.selectedItems = [];
        this.lastQueryBody = body;
        this.queryStateService.setQueryState(this.ProgNo, frm.getRawValue());
      });
    });
  }

  onDelete(items: TLS42030Data[]): void {
    if (!items.length) {
      this.messageService.warnBubble('請先勾選要刪除的資料');
      return;
    }
    this.messageService.confirm({
      header: `是否確認刪除 ${items.length} 筆資料（連同分類商品）？`,
      accept: () => {
        this.service.deleteTLS42030(items.map(i => i.ID))
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe(() => {
            this.messageService.successBubble('刪除成功');
            this.onSubmit(this.queryForm);
          });
      },
    });
  }
}
