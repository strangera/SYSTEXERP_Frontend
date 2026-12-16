import { Component, OnInit, ViewChild } from '@angular/core';
import { FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { untilDestroyed } from '@ngneat/until-destroy';
import { TranslateModule } from '@ngx-translate/core';
import {
  Cpm13050Service,
  QueryCPM13050Request
} from '@service/api/cpm/cpm13050.service';
import { DropDownListService } from '@service/utility/dropDownList.service';
import { BasicQueryPageComponent } from '@shared/componentextends/basic-qpage/basic-query-page.component';
import { CPM13050TableComponent } from './cpm13050-table.component';
import {
  Column,
  LazyLoadEvent,
  createPaginationConfig,
  formatAmount,
  formatDateTime,
  formatDateToYYYY_MM_DD
} from '@others/component/table/table.model';
import { AccordionModule } from 'primeng/accordion';
import { ButtonModule } from 'primeng/button';
import { finalize } from 'rxjs';
import { MenubarComponent } from '../../../shared/components/menubar/menubar.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { CalendarRangeComponent } from '../../../shared/components/calendar-range/calendar-range.component';
import { DropdownComponent } from '../../../shared/components/dropdown/dropdown.component';

@Component({
  selector: 'app-cpm13050',
  templateUrl: './cpm13050.component.html',
  standalone: true,
  imports: [
    DropdownComponent,
    ButtonModule,
    CPM13050TableComponent,
    CalendarRangeComponent,
    MenubarComponent,
    ButtonComponent,
    AccordionModule,
    FormsModule,
    ReactiveFormsModule,
    TranslateModule
  ]
})
export class CPM13050Component
  extends BasicQueryPageComponent<any>
  implements OnInit {

  @ViewChild('reportTable')
  reportTable!: CPM13050TableComponent;

  hasQueried = false;

  /** 分頁及排序 */
  pageSize = 30;
  pageIndex = 1;

  multiSortMeta = [
    { field: 'PKG_disc_shop_name', order: 1 },
    { field: 'TXN_Date', order: 1 }
  ];

  queryForm = this.formBuilder.group({
    TXN_BDATE: [new Date(), [Validators.required]],
    TXN_EDATE: [new Date(), [Validators.required]],
    PKG_disc_shop_name: [''],
    PKG_disc_rule_name: [''],
    displayMode: ['M', [Validators.required]],
    ...createPaginationConfig([
      { field: 'PKG_disc_shop_name', order: 1 },
      { field: 'TXN_Date', order: 1 }
    ]),
  });

  totalRecords = 0;
  data: any[] = [];
  footerData: Record<string, number> = {};
  subTotalData: any[] = [];

  groupRowsBy = 'PKG_disc_shop_name';

  /** 最後一次成功的查詢條件 */
  historyRequestBody: QueryCPM13050Request | null = null;

  btnLoading = false;
  btnLoading2 = false;

  PKG_disc_shop_name_Options: {
    label: string;
    value: string;
  }[] = [];

  PKG_disc_rule_name_Options: {
    label: string;
    value: string;
  }[] = [];

  displayModeOptions = [
    { value: 'M', label: '彙總' },
    { value: 'D', label: '明細' },
  ];

  columns: Column[] = [];

  constructor(
    private readonly dropDownListService: DropDownListService,
    public readonly cpm13050Service: Cpm13050Service
  ) {
    super();
  }

  ngOnInit(): void {
    this.initializePage(
      'CPM13050',
      '/CPM/CPM13050cru',
      this.queryForm,
      (frm) => this.onSubmit(frm)
    );

    this.loadDropdowns();

    this.updateTableColumns(
      this.queryForm.value.displayMode!
    );
  }

  /** 讀取下拉資料 */
  loadDropdowns(): void {

    // 店家名稱
    this.dropDownListService
      .queryCPM13050_ShopNameDropDownList()
      .pipe(untilDestroyed(this))
      .subscribe(res => {
        if (res?.Status === '0000' && res.Data) {
          this.PKG_disc_shop_name_Options =
            res.Data.map(item => ({
              label: item.Name,
              value: item.No
            }));
        }
      });

    // 折扣名稱
    this.dropDownListService
      .queryCPM13050_RuleNameDropDownList()
      .pipe(untilDestroyed(this))
      .subscribe(res => {
        if (res?.Status === '0000' && res.Data) {
          this.PKG_disc_rule_name_Options =
            res.Data.map(item => ({
              label: item.Name,
              value: item.No
            }));
        }
      });
  }

  /** 根據顯示模式切換欄位 */
  updateTableColumns(showType: string): void {

    if (showType === 'D') {

      // 明細
      this.columns = [
        {
          field: 'TXN_Date',
          header: '日期',
          visible: true,
          showSort: true
        },
        {
          field: 'PKG_disc_shop_name',
          header: '店家名稱',
          visible: true,
          showSort: false
        },
        {
          field: 'PKG_entrance_uuid',
          header: '入場紀錄ID',
          visible: true,
          showSort: false
        },
        {
          field: 'PKG_pricing_start_at',
          header: '入場時間',
          visible: true,
          format: formatDateTime,
          showSort: false
        },
        {
          field: 'PKG_pricing_end_at',
          header: '出場時間',
          visible: true,
          format: formatDateTime,
          showSort: false
        },
        {
          field: 'PKG_license_plate_no',
          header: '車牌號碼',
          visible: true,
          showSort: false
        },
        {
          field: 'PKG_disc_rule_name',
          header: '折扣名稱',
          visible: true,
          showSort: false
        },
        {
          field: 'PKG_discount_time',
          header: '折抵時數',
          visible: true,
          format: formatAmount,
          isSubTotal: true,
          isTotal: true,
          showSort: false
        },
        {
          field: 'PKG_discount_fee',
          header: '折抵金額',
          visible: true,
          format: formatAmount,
          isSubTotal: true,
          isTotal: true,
          showSort: false
        },
      ];

    } else {

      // 彙總
      this.columns = [
        {
          field: 'TXN_Date',
          header: '日期',
          visible: true,
          showSort: true
        },
        {
          field: 'PKG_disc_shop_name',
          header: '店家名稱',
          visible: true,
          showSort: false
        },
        {
          field: 'PKG_disc_rule_name',
          header: '折扣名稱',
          visible: true,
          showSort: false
        },
{
  field: 'CNT',
  header: '筆數',
  visible: true,
  format: formatAmount,
  isSubTotal: true,
  isTotal: false,
  showSort: false
},
        {
          field: 'PKG_discount_time',
          header: '實際抵扣時數',
          visible: true,
          format: formatAmount,
          isSubTotal: true,
          isTotal: true,
          showSort: false
        },
        {
          field: 'PKG_discount_fee',
          header: '實際抵扣金額',
          visible: true,
          format: formatAmount,
          isSubTotal: true,
          isTotal: true,
          showSort: false
        },
      ];
    }
  }

  /** 重新設定分頁 */
  private resetPagination(): void {

    this.pageIndex = 1;

    // 保留使用者選擇的每頁筆數
    this.pageSize = this.reportTable?.rows || 30;

    this.multiSortMeta = [
      { field: 'PKG_disc_shop_name', order: 1 },
      { field: 'TXN_Date', order: 1 }
    ];

    this.queryForm.patchValue({
      pageIndex: this.pageIndex,
      pageSize: this.pageSize,
      SortBy: this.multiSortMeta
    });

    // 重置共用表格的分頁狀態
    if (this.reportTable) {
      this.reportTable.first = 0;
      this.reportTable.selectedPage = 1;
      this.reportTable.rows = this.pageSize;
      this.reportTable.multiSortMeta = this.multiSortMeta;
    }
  }

  /** 點擊查詢按鈕 */
  onSubmit(frm: FormGroup): void {

    if (this.loading) {
      return;
    }

    this.handleSubmit(frm, () => {

      this.resetPagination();

      const v = frm.getRawValue();

      this.updateTableColumns(v.displayMode);

      const body: QueryCPM13050Request = {
        PageSize: this.pageSize,
        PageIndex: this.pageIndex,
        SortBy: this.multiSortMeta,

        TXN_BDATE:
          formatDateToYYYY_MM_DD(v.TXN_BDATE) || undefined,

        TXN_EDATE:
          formatDateToYYYY_MM_DD(v.TXN_EDATE) || undefined,

        shop_nameList:
          v.PKG_disc_shop_name
            ? [v.PKG_disc_shop_name]
            : [],

        rule_nameList:
          v.PKG_disc_rule_name
            ? [v.PKG_disc_rule_name]
            : [],

        ShowType: v.displayMode
      };

      this.executeQuery(body);
    });
  }

  /** Lazy Load：切換頁數、每頁筆數、排序 */
  onLazyLoad(event: LazyLoadEvent): void {

    if (
      !this.hasQueried ||
      !this.historyRequestBody ||
      this.loading
    ) {
      return;
    }

    const pageIndex = event.pageIndex || 1;
    const pageSize = event.pageSize || 30;

    const dateOrder = Array.isArray(event.SortBy)
      ? event.SortBy.find(s => s.field === 'TXN_Date')?.order
      : undefined;
    const sortBy = [
      { field: 'PKG_disc_shop_name', order: 1 },
      { field: 'TXN_Date', order: (dateOrder ?? this.multiSortMeta[1]?.order) === -1 ? -1 : 1 }
    ];

    // 避免重複觸發相同查詢
    if (
      pageIndex === this.historyRequestBody.PageIndex &&
      pageSize === this.historyRequestBody.PageSize &&
      JSON.stringify(sortBy) ===
        JSON.stringify(this.historyRequestBody.SortBy)
    ) {
      return;
    }

    this.pageIndex = pageIndex;
    this.pageSize = pageSize;

    this.multiSortMeta = sortBy;

    // 同步分頁及排序條件
    this.queryForm.patchValue({
      pageIndex: this.pageIndex,
      pageSize: this.pageSize,
      SortBy: this.multiSortMeta
    });

    // 使用最後一次成功的查詢條件，
    // 避免尚未送出的表單內容影響分頁結果
    const body: QueryCPM13050Request = {
      ...this.historyRequestBody,
      PageIndex: this.pageIndex,
      PageSize: this.pageSize,
      SortBy: this.multiSortMeta
    };

    console.log('Lazy Load 查詢參數:', body);

    this.executeQuery(body);
  }

  /** 自動重新查詢 */
  autoRequery(): void {

    if (!this.historyRequestBody || this.loading) {
      return;
    }

    const showType = this.queryForm.value.displayMode;

    if (!showType) {
      return;
    }

    this.resetPagination();

    this.updateTableColumns(showType);

    const updatedBody: QueryCPM13050Request = {
      ...this.historyRequestBody,
      PageIndex: this.pageIndex,
      PageSize: this.pageSize,
      SortBy: this.multiSortMeta,
      ShowType: showType
    };

    this.executeQuery(updatedBody);
  }

  /** 執行查詢的共用方法 */
  private executeQuery(body: QueryCPM13050Request): void {

    this.loading = true;

    this.cpm13050Service
      .queryCPM13050(body)
      .pipe(
        untilDestroyed(this),
        this.withLoading()
      )
      .subscribe({
        next: (res) => {

          if (res?.Status !== '0000') {
            return;
          }

          this.hasQueried = true;

          const rows = res?.Data?.Datas ?? [];

          const offset =
            ((body.PageIndex || 1) - 1) *
            (body.PageSize || 30);

          // 建立共用表格使用的唯一 Key
this.data = rows.map((item, index) => ({
            ...item,
            CNT: Number(item.CNT ?? 0),
            _rowKey: offset + index + 1
          }));

          // 後端回傳的全部資料總計
          this.footerData = {
  PKG_discount_time: res?.Data?.SumData?.PKG_discount_time ?? 0,
  PKG_discount_fee: res?.Data?.SumData?.PKG_discount_fee ?? 0
};

          // 保留後端小計資料
          this.subTotalData =
            res?.Data?.DetailSumData ?? [];

          // 必須使用後端回傳的總筆數
          this.totalRecords =
            Number(res?.TotalCount ?? rows.length);

          this.historyRequestBody = { ...body };

          // 儲存實際查詢條件
          this.queryStateService.setQueryState(
            this.ProgNo,
            {
              TXN_BDATE: body.TXN_BDATE,
              TXN_EDATE: body.TXN_EDATE,
              PKG_disc_shop_name:
                body.shop_nameList?.[0] ?? '',
              PKG_disc_rule_name:
                body.rule_nameList?.[0] ?? '',
              displayMode: body.ShowType,
              pageIndex: body.PageIndex,
              pageSize: body.PageSize,
              SortBy: body.SortBy
            }
          );

          console.log('目前頁數:', body.PageIndex);
          console.log('每頁筆數:', body.PageSize);
          console.log('本次載入筆數:', this.data.length);
          console.log('全部資料筆數:', this.totalRecords);
        },
        error: (err) => {

          // 查詢失敗時恢復上次成功的分頁狀態
          if (this.historyRequestBody) {
            this.pageIndex =
              this.historyRequestBody.PageIndex || 1;

            this.pageSize =
              this.historyRequestBody.PageSize || 30;

            this.queryForm.patchValue({
              pageIndex: this.pageIndex,
              pageSize: this.pageSize,
              SortBy: this.historyRequestBody.SortBy
            });

            if (this.reportTable) {
              this.reportTable.rows = this.pageSize;
              this.reportTable.first =
                (this.pageIndex - 1) * this.pageSize;

              this.reportTable.selectedPage =
                this.pageIndex;
            }
          }

          console.error('CPM13050 查詢失敗:', err);
        }
      });
  }

  /** 匯出 PDF */
  onExportPDF(): void {

    if (!this.historyRequestBody) {
      return;
    }

    this.btnLoading = true;

    this.cpm13050Service
      .exportCPM13050PDF(this.historyRequestBody)
      .pipe(
        untilDestroyed(this),
        finalize(() => this.btnLoading = false)
      )
      .subscribe({
        next: (res) => {
          this.downloadFile(
            res.body ?? new Blob(),
            'APS期間抵扣報表.pdf'
          );
        }
      });
  }

  /** 匯出 Excel */
  onExportExcel(): void {

    if (!this.historyRequestBody) {
      return;
    }

    this.btnLoading2 = true;

    this.cpm13050Service
      .exportCPM13050(this.historyRequestBody)
      .pipe(
        untilDestroyed(this),
        finalize(() => this.btnLoading2 = false)
      )
      .subscribe({
        next: (res) => {
          this.downloadFile(
            res.body ?? new Blob(),
            'APS期間抵扣報表.xlsx'
          );
        }
      });
  }

  /** 共用下載方法 */
  private downloadFile(
    blob: Blob,
    filename: string
  ): void {

    if (!blob || blob.size === 0) {
      return;
    }

    const url = globalThis.URL.createObjectURL(blob);

    const a = document.createElement('a');

    a.href = url;
    a.download = filename;

    document.body.appendChild(a);

    a.click();

    globalThis.URL.revokeObjectURL(url);

    document.body.removeChild(a);
  }
}
