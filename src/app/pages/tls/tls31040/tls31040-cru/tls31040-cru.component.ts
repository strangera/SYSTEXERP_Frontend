import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { TableReportComponent } from '@shared/components/table-report/table-report.component';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { finalize } from 'rxjs';
import { formatPercentage } from 'src/app/others/component/table/table.model';
import { TLS31020Total, footerShowTotal } from 'src/app/service/api/tls/tls31020.service';
import { TLS31040DetailItem, TLS31040DetailRequest, TLS31040Item, TLS31040PrintDetailRequest, TLS31040Request, Tls31040Service } from 'src/app/service/api/tls/tls31040.service';
import { NotificationService } from 'src/app/shared/components/notification-message/notification.service';
import { environment } from 'src/environments/environment';
import { ReportColumn } from '@shared/components/table-report/table-report.model';
import { ColumnGroup, formatAmount } from '@pages/tls/tls2f010-cru/tls2f010-table-report.model';
import { applyDisplayStatusVisibility } from '../../TLS30000/common/report-display-status.util';
import { formatReportInt, formatReportRate, formatReportSpace } from '@pages/tls/TLS30000/common/report-number-format.util';
import { isMonthlyReportType } from '@pages/tls/TLS30000/common/report-date-range.util';

@Component({
  selector: 'app-tls31040-cru',
  standalone: true,
  imports: [TableReportComponent, ButtonModule, DialogModule],
  templateUrl: './tls31040-cru.component.html'
})
export class Tls31040CRUComponent implements OnChanges {
  private readonly tls31040Service = inject(Tls31040Service);
  private readonly messageService = inject(NotificationService);

  @Input() visible = false;
  @Input() rowData: TLS31040Item | null = null;
  @Input() queryConditions: TLS31040Request | null = null;
  @Output() visibleChange = new EventEmitter<boolean>();

  loading = false;
  btnPDFLoading = false;
  btnExcelLoading = false;
  totalRecords = 0;
  data: TLS31040DetailItem[] = [];
  footerTotal: TLS31020Total | null = null;
  footershowTotal: footerShowTotal | null = null;
  historyRequestBody: TLS31040DetailRequest | null = null;

  /** 上次明細查詢是月/半年/年報表：顯示月坪效＋月坪貢獻，且營業期間不足的列標紅 */
  private monthSpaceVisible = false;

  readonly detailQueryFn = (body: TLS31040DetailRequest) =>
    this.tls31040Service.queryTLS31040Detail(body);

  columns: ReportColumn[] = this.withPartialRowClass([
    { field: 'building_desc', header: '館別', align: 'left' },
    { field: 'org_name', header: '組織名稱', align: 'left' },
    { field: 'tlt_kind', header: '櫃別', align: 'left' },
    { field: 'tlt_no', header: '專櫃編號', align: 'left' },
    { field: 'location_no', header: '位置編號', align: 'left' },
    { field: 'tlt_name', header: '專櫃名稱', align: 'left' },
    { field: 'budget', header: '營業目標', groupField: '營業額', align: 'right', format: formatReportInt, reportType: 'integer' },
    { field: 'AVN_TotSaleAmt', header: '營業實績', groupField: '營業額', align: 'right', format: formatReportInt, reportType: 'integer' },
    { field: 'AchievementRate', header: '達成率', groupField: '營業額', align: 'right', format: formatReportRate, exportFormat: 'percentage1' },
    { field: 'BudgetRate', header: '營業目標佔比', groupField: '營業佔比', format: (v) => formatPercentage(v, 2), align: 'right' },
    { field: 'PerformanceRate', header: '營業實績佔比', groupField: '營業佔比', format: (v) => formatPercentage(v, 2), align: 'right' },
    { field: 'TxnCount', header: '交易筆數', groupField: '客單價', format: formatAmount, align: 'right' },
    { field: 'AvgTicket', header: '客單價', groupField: '客單價', align: 'right', format: formatReportInt, reportType: 'integer' },
    { field: 'tlt_space', header: '坪數', groupField: '營業坪效', align: 'right', format: formatReportSpace, exportFormat: 'decimal2' },
    { field: 'MonthlyPSM', header: '坪效', groupField: '營業坪效', format: (v) => v === undefined ? '' : formatAmount(v), align: 'right' },
    { field: 'MonthlyPayment', header: '月坪貢獻', groupField: '營業坪效', format: formatReportInt, align: 'right', visible: false },
    { field: 'MonthlyBudgetTotal', header: '月營業目標', groupField: '月累計', align: 'right', format: formatReportInt, reportType: 'integer' },
    { field: 'MonthlySalesTotal', header: '月營業實績', groupField: '月累計', align: 'right', format: formatReportInt, reportType: 'integer' },
    { field: 'CompletionRate', header: '完成率', groupField: '月累計', align: 'right', format: formatReportRate, exportFormat: 'percentage1' },

    { field: 'PrePerformance', header: '預售業績', visible: false, align: 'right', format: formatReportInt, reportType: 'integer' },
    { field: 'ConsumerNum', header: '消費人數', visible: false, format: formatAmount, align: 'right' },
    { field: 'ConsumerOrder', header: '消費客單', visible: false, align: 'right', format: formatReportInt, reportType: 'integer' }
  ]);

  /** 整列紅字：每個欄位的 cellClass 都看同一個旗標與列的 IsPartialPeriod（總計列 field='footer' 不標） */
  private withPartialRowClass(cols: ReportColumn[]): ReportColumn[] {
    return cols.map((col) => ({
      ...col,
      cellClass: (row: TLS31040DetailItem, field?: string) => (this.isPartialPeriod(row, field) ? 'text-red-500' : ''),
    }));
  }

  private isPartialPeriod(row: TLS31040DetailItem, field?: string): boolean {
    return this.monthSpaceVisible && field !== 'footer' && row.IsPartialPeriod === true;
  }

  private setMonthSpaceColumnsVisible(monthly: boolean) {
    this.monthSpaceVisible = monthly;
    this.columns = this.columns.map((col) => {
      if (col.field === 'MonthlyPSM') return { ...col, header: monthly ? '月坪效' : '坪效', format: monthly ? formatReportInt : formatAmount };
      if (col.field === 'MonthlyPayment') return { ...col, visible: monthly };
      return col;
    });
  }

  // --- 動態欄位重構點 --- (在 queryDetail / sync 呼叫時根據主查詢帶入 visible 狀態)
  private syncColumnsVisibility(): void {
    const q = this.queryConditions;
    if (!q) return;

    this.columns = applyDisplayStatusVisibility(this.columns, {
      preSale: q.PreSale === true,
      consumerNum: q.ConsumerNum === true,
    });
  }

  // --- 動態欄位重構點 --- (建立 Request 時一併帶入 PreSale / ConsumerNum)
  private buildRequest(): TLS31040DetailRequest {
    const q = this.queryConditions!;
    return {
      TXN_DateS: q.TXN_DateS,
      TXN_DateE: q.TXN_DateE,
      TLT_NO: q.TLT_NO ?? [],
      tlt_building: q.tlt_building ?? [],
      tlt_floor: q.tlt_floor ?? [],
      area_no: q.area_no ?? [],
      bus_type: q.bus_type ?? [],
      bus_class: q.bus_class ?? [],
      bus_sclass: q.bus_sclass ?? [],
      tlt_kind: this.rowData!.tlt_kind,
      tlt_term_type: q.tlt_term_type ?? [],
      org_id: q.org_id ?? [],
      TaxType: q.TaxType,
      IsRece_Yn: q.IsRece_Yn,
      PreSale: q.PreSale,
      ConsumerNum: q.ConsumerNum,
      pageSize: 100,
      ReportType: q.ReportType,
    };
  }

  private queryDetail(): void {
    this.syncColumnsVisibility();
    const request = this.buildRequest();
    this.historyRequestBody = request;
    this.loading = true;
    this.tls31040Service.queryTLS31040Detail(request)
      .pipe(finalize(() => this.loading = false))
      .subscribe(res => {
        this.setMonthSpaceColumnsVisible(isMonthlyReportType(request.ReportType));
        this.data = res.Data ?? [];
        this.footerTotal = res.TotalData ?? null;
        this.footershowTotal = this.footerTotal ? {
          budget: this.footerTotal.TotalBudget,
          AVN_TotSaleAmt: this.footerTotal.TotalSales,
          TxnCount: this.footerTotal.TotalTxnCount,
          AvgTicket: this.footerTotal.AvgTicket,
          MonthlyPSM: this.footerTotal.AvgPSM,
          MonthlyPayment: this.footerTotal.AvgMonthlyPayment,
          MonthlyBudgetTotal: this.footerTotal.TotalMonthlyBudget,
          MonthlySalesTotal: this.footerTotal.TotalMonthlySales,
          AchievementRate: this.footerTotal.AvgAchievementRate,
          CompletionRate: this.footerTotal.AvgCompletionRate,
          PrePerformance: this.footerTotal.TotalPrePerformance,
          ConsumerNum: this.footerTotal.TotalConsumerNum,
          ConsumerOrder: this.footerTotal.TotalConsumerOrder,
        } : null;
        this.totalRecords = res.TotalCount;
      });
  }

  columnGroup: ColumnGroup[] = [
    { field: '營業額', header: '營業額' },
    { field: '營業佔比', header: '營業佔比' },
    { field: '客單價', header: '客單價' },
    { field: '營業坪效', header: '營業坪效' },
    { field: '月累計', header: '月累計' },
  ];

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible']?.currentValue === true && this.rowData && this.queryConditions) {
      this.data = [];
      this.footerTotal = null;
      this.footershowTotal = null;
      this.totalRecords = 0;
      this.queryDetail();
    }
  }

  onReport(isExcel: boolean): void {
    if (!this.historyRequestBody) return;
    const req: TLS31040PrintDetailRequest = {
      ...this.historyRequestBody,
      IsMerge: true,
      IsExcel: isExcel,
    };
    if (isExcel) {
      this.btnExcelLoading = true;
      this.tls31040Service.printTLS31040Detail(req)
        .pipe(finalize(() => this.btnExcelLoading = false))
        .subscribe(res => {
          this.messageService.successBubble(res.Message);
          if (res.Data?.Print_URL) {
            globalThis.open(environment.ApiUrl + res.Data.Print_URL, '_blank');
          }
        });
    } else {
      this.btnPDFLoading = true;
      this.tls31040Service.printTLS31040Detail(req)
        .pipe(finalize(() => this.btnPDFLoading = false))
        .subscribe(res => {
          this.messageService.successBubble(res.Message);
          if (res.Data?.Print_URL) {
            globalThis.open(environment.ApiUrl + res.Data.Print_URL, '_blank');
          }
        });
    }
  }

}
