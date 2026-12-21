import { ApiResponse } from '@shared/utils/rxjs-operators/validate-api-response';
import { Component, EventEmitter, inject, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { TableReportComponent } from '@shared/components/table-report/table-report.component';
import { formatAmountWithDecimals } from '@shared/components/table-report/table-report.model';
import { formatAmount } from '@others/component/table/table.model';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { finalize } from 'rxjs';
import { TLS32040Request, TLS32040Response } from 'src/app/service/api/tls/tls32040.service';
import { TLS32060Request, TLS32060Response, TLS32060Service } from 'src/app/service/api/tls/tls32060.service';
import { NotificationService } from '../../../../shared/components/notification-message/notification.service';
import { ReportColumn } from '@shared/components/table-report/table-report.model';
import { formatReportInt, formatReportRate, formatReportRatio, formatReportSpace } from '@pages/tls/TLS30000/common/report-number-format.util';

// 比照 TLS32060(各櫃業績報表) 下鑽：點擊 TEAM 列時改查各櫃層級明細，
// 直接沿用 TLS32060Service.queryTLS32060 + 其既有 ReportColumn 定義，不再呼叫 queryTLS32040Detail。
@Component({
  selector: 'app-tls32040-cru',
  standalone: true,
  imports: [TableReportComponent, ButtonModule, DialogModule],
  templateUrl: './tls32040-cru.component.html'
})
export class Tls32040CRUComponent implements OnChanges {
  private readonly tls32060Service = inject(TLS32060Service);
  private readonly messageService = inject(NotificationService);

  @Input() visible = false;
  @Input() rowData: TLS32040Response | null = null;
  @Input() queryConditions: TLS32040Request | null = null;
  @Input() preSale = false;      // 主頁【預售】勾選
  @Input() consumerNum = false;  // 主頁【消費人數】勾選
  @Output() visibleChange = new EventEmitter<boolean>();

  loading = false;
  totalRecords = 0;
  data: TLS32060Response[] = [];
  historyRequestBody: TLS32060Request | null = null;

  readonly detailQueryFn = (body: TLS32060Request) =>
    this.tls32060Service.queryTLS32060(body);

  // 欄位定義比照 TLS32060 現有 ReportColumn（館別/中小分類/專櫃編號/專櫃名稱/位置編號等）
  columns: ReportColumn[] = [
    { field: 'BuildingName', header: '館別', visible: true, align: 'left' },
    { field: 'TeamId', header: '單位代碼', visible: true, align: 'left' },
    { field: 'TeamName', header: '單位名稱', visible: true, align: 'left' },
    { field: 'OrgId', header: '樓組代碼', visible: true, align: 'left' },
    { field: 'OrgName', header: '樓組名稱', visible: true, align: 'left' },
    { field: 'BusClass', header: '中分類代碼', visible: true, align: 'left' },
    { field: 'BusClassName', header: '中分類名稱', visible: true, align: 'left' },
    { field: 'BusSClass', header: '小分類代碼', visible: true, align: 'left' },
    { field: 'BusSClassName', header: '小分類名稱', visible: true, align: 'left' },
    { field: 'TltNo', header: '專櫃編號', visible: true, align: 'left' },
    { field: 'TltName', header: '專櫃名稱', visible: true, align: 'left' },
    { field: 'TltKindName', header: '櫃別名稱', visible: true, align: 'left' },
    { field: 'LocationNo', header: '位置編號', visible: true, align: 'left' },

    { field: 'Base_Target', header: '本期銷售目標', visible: true, format: formatReportInt, reportType: 'integer', align: 'right' },
    { field: 'Base_SaleAmt', header: '本期銷售金額', visible: true, format: formatReportInt, reportType: 'integer', align: 'right' },
    { field: 'Base_AchieveRate', header: '本期達成率', visible: true, format: formatReportRatio, reportType: 'ratio1', align: 'right' },
    { field: 'Base_TxnCnt', header: '本期交易筆數', visible: true, format: formatAmount, align: 'right' },
    { field: 'Base_CustCnt', header: '本期來客數', visible: true, format: formatAmount, align: 'right' },
    { field: 'Base_AvgTicket', header: '本期客單價', visible: true, format: formatReportInt, reportType: 'integer', align: 'right' },
    { field: 'Base_PrePerformance', header: '本期預售實績', visible: false, format: formatReportInt, reportType: 'integer', align: 'right' },
    { field: 'Base_ConsumerNum', header: '本期消費人數', visible: false, format: formatAmount, align: 'right' },
    { field: 'Base_ConsumerOrder', header: '本期消費客單', visible: false, format: formatReportInt, reportType: 'integer', align: 'right' },
    { field: 'Base_MonthSpaceEff', header: '本期月坪效', visible: false, format: (value) => formatAmountWithDecimals(value, 0), align: 'right' },
    { field: 'Base_MonthSpaceContrib', header: '本期月坪貢獻', visible: false, format: (value) => formatAmountWithDecimals(value, 0), align: 'right' },

    { field: 'Comp_SaleAmt', header: '上期銷售金額', visible: true, format: formatReportInt, reportType: 'integer', align: 'right' },
    { field: 'Comp_TxnCnt', header: '上期交易筆數', visible: true, format: formatAmount, align: 'right' },
    { field: 'Comp_AvgTicket', header: '上期客單價', visible: true, format: formatReportInt, reportType: 'integer', align: 'right' },
    { field: 'Comp_PrePerformance', header: '上期預售實績', visible: false, format: formatReportInt, reportType: 'integer', align: 'right' },
    { field: 'Comp_ConsumerNum', header: '上期消費人數', visible: false, format: formatAmount, align: 'right' },
    { field: 'Comp_ConsumerOrder', header: '上期消費客單', visible: false, format: formatReportInt, reportType: 'integer', align: 'right' },
    { field: 'Comp_MonthSpaceEff', header: '上期月坪效', visible: false, format: (value) => formatAmountWithDecimals(value, 0), align: 'right' },
    { field: 'Comp_MonthSpaceContrib', header: '上期月坪貢獻', visible: false, format: (value) => formatAmountWithDecimals(value, 0), align: 'right' },

    { field: 'Growth_SaleAmtPct', header: '成長比', visible: true, format: formatReportRatio, reportType: 'ratio1', align: 'right' },
    { field: 'Diff_SaleAmt', header: '銷售金額差異', visible: true, format: formatReportInt, reportType: 'integer', align: 'right' },
    { field: 'Diff_TxnCnt', header: '交易筆數差異', visible: true, format: formatAmount, align: 'right' },
    { field: 'Diff_AvgTicket', header: '客單價差異', visible: true, format: formatReportInt, reportType: 'integer', align: 'right' },
    { field: 'Diff_PrePerformance', header: '預售實績差異', visible: false, format: formatReportInt, reportType: 'integer', align: 'right' },
    { field: 'Diff_ConsumerNum', header: '消費人數差異', visible: false, format: formatAmount, align: 'right' },
    { field: 'Diff_ConsumerOrder', header: '消費客單差異', visible: false, format: formatReportInt, reportType: 'integer', align: 'right' },
    { field: 'Diff_MonthSpaceEff', header: '月坪效差異', visible: false, format: (value) => formatAmountWithDecimals(value, 0), align: 'right' },
    { field: 'Diff_MonthSpaceContrib', header: '月坪貢獻差異', visible: false, format: (value) => formatAmountWithDecimals(value, 0), align: 'right' },

    { field: 'Space', header: '營業坪數', visible: true, format: (value) => formatAmountWithDecimals(value, 2), exportFormat: 'decimal2', align: 'right' },
  ];

  private monthSpaceVisible = false;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['preSale'] || changes['consumerNum']) {
      this.setOptionalColumnsVisible();
    }
    if (changes['visible']?.currentValue === true && this.rowData && this.queryConditions) {
      this.data = [];
      this.totalRecords = 0;
      this.setMonthSpaceColumnsVisible(['MONTH', 'HALFYEAR', 'YEAR'].includes(this.queryConditions.ReportType));
      this.queryDetail();
    }
  }

  // 月、半年、年報：櫃位本期或上期營業期間不足時整列標紅；小計／總計列（field 有值）不標
  private isPartialPeriod(row: TLS32060Response, field?: string): boolean {
    return this.monthSpaceVisible && !field && (row.Base_IsPartialPeriod === true || row.Comp_IsPartialPeriod === true);
  }

  private setMonthSpaceColumnsVisible(visible: boolean): void {
    this.monthSpaceVisible = visible;
    const fields = [
      'Base_MonthSpaceEff', 'Base_MonthSpaceContrib',
      'Comp_MonthSpaceEff', 'Comp_MonthSpaceContrib',
      'Diff_MonthSpaceEff', 'Diff_MonthSpaceContrib',
    ];
    this.columns = this.columns.map((col): ReportColumn => ({
      ...col,
      visible: fields.includes(col.field) ? visible : col.visible,
      cellClass: (row: TLS32060Response, field?: string) => this.isPartialPeriod(row, field) ? 'text-red-500' : '',
    }));
  }

  // 同主頁：依【預售】、【消費人數】勾選顯示對應欄位
  private setOptionalColumnsVisible(): void {
    const visibleMap: Record<string, boolean> = {
      Base_PrePerformance: this.preSale,
      Comp_PrePerformance: this.preSale,
      Diff_PrePerformance: this.preSale,
      Base_ConsumerNum: this.consumerNum,
      Comp_ConsumerNum: this.consumerNum,
      Diff_ConsumerNum: this.consumerNum,
      Base_ConsumerOrder: this.consumerNum,
      Comp_ConsumerOrder: this.consumerNum,
      Diff_ConsumerOrder: this.consumerNum,
    };
    this.columns = this.columns.map(col => ({ ...col, visible: visibleMap[col.field] ?? col.visible }));
  }

  // 沿用主查詢頁的 historyRequestBody，僅將被點擊列的 OrgId 帶入 OrgList
  private buildRequest(): TLS32060Request {
    const q = this.queryConditions!;
    return {
      ...q,
      OrgList: this.rowData!.OrgId ?? '',
    } as TLS32060Request;
  }

  private queryDetail(): void {
    const request = this.buildRequest();
    this.historyRequestBody = request;
    this.loading = true;
    this.tls32060Service.queryTLS32060(request)
      .pipe(finalize(() => this.loading = false))
      .subscribe((res: ApiResponse<TLS32060Response[]>) => {
        this.data = res.Data ?? [];
        this.totalRecords = (res.TotalCount && res.TotalCount > 0) ? res.TotalCount : (this.data?.length ?? 0);
      });
  }
}
