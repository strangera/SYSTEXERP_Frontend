import { Component, DestroyRef, EventEmitter, inject, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { formatAmount } from '@others/component/table/table.model';
import { isMonthlyReportType } from '@pages/tls/TLS30000/common/report-date-range.util';
import { formatReportInt, formatReportRate } from '@pages/tls/TLS30000/common/report-number-format.util';
import { TableReportComponent } from '@shared/components/table-report/table-report.component';
import { formatAmountWithDecimals, ReportColumn } from '@shared/components/table-report/table-report.model';
import { DialogModule } from 'primeng/dialog';
import { map } from 'rxjs';
import { TLS26060Data, TLS26060QueryRequest } from 'src/app/service/api/tls/tls26060.service';
import { TLS26070Data, TLS26070QueryRequest, TLS26070Service } from 'src/app/service/api/tls/tls26070.service';
import { getSYS1000Options } from 'src/app/service/system/sys1000.service';
import { withFooterLabel } from '../../tls26050/footer-label.util';

// 新增各櫃層級明細 Modal，比照 TLS32040/32050、TLS26050 的做法（Dialog + app-table-report）：
// 內容改呼叫 TLS26070Service.queryTLS26070，欄位比照 TLS26070 現有 columns 定義。
//
// ⚠️ 查詢條件疊加限制（跟 TLS26050 同一個已知風險，這裡更明顯）：TLS26070QueryRequest 沒有
// team_name/division_name 篩選參數（跟 TLS26060Request 欄位一致：floor/region/bus_type/bus_class/
// tlt_kind/tlt_term_type/org_id/tlt_no/tax）。TLS26060Response（已讀後端模型確認）比 TLS26050Response
// 還少：連 bus_type/bus_type_name 代碼欄位都沒有（TLS26060 本來就是「中分類」層級報表，只有
// bus_class_name 名稱、沒有中分類代碼），所以這裡唯一能疊加、且在 TLS26070QueryRequest 有對應篩選
// 參數的欄位只剩 tlt_kind（櫃別代碼）。team_name/division_name/bus_class_name 都只能當 Modal 標題
// 顯示脈絡，無法送進查詢條件——這是已跟需求方確認過的已知精準度落差（見 SPEC-業績報表各櫃層級下鑽
// 的「已知風險」段落），使用時 Modal 顯示的會是「主查詢條件 + 該列櫃別」範圍內的各櫃明細，不會精準
// 縮到單一 TEAM/組別/中分類。
@Component({
  selector: 'app-tls26060-cru',
  standalone: true,
  imports: [TableReportComponent, DialogModule],
  templateUrl: './tls26060-cru.component.html'
})
export class Tls26060CRUComponent implements OnChanges {
  private readonly tls26070Service = inject(TLS26070Service);
  private readonly destroyRef = inject(DestroyRef);

  @Input() visible = false;
  @Input() rowData: TLS26060Data | null = null;
  @Input() queryConditions: TLS26060QueryRequest | null = null;
  @Output() visibleChange = new EventEmitter<boolean>();

  loading = false;
  totalRecords = 0;
  data: TLS26070Data[] = [];
  footerData: TLS26070Data[] = [];
  historyRequestBody: TLS26070QueryRequest | null = null;
  columns: ReportColumn[] = [];

  readonly detailQueryFn = (body: TLS26070QueryRequest) =>
    this.tls26070Service.queryTLS26070(body).pipe(
      // 比照 TLS26050-cru：SumData（A1/A2 小計）+ AllData（總計）放 footer，分頁/排序重查時一併更新
      // SumData 的 tlt_no 是櫃數統計、tlt_building 是館別，清空後改由 group_name 當列標題
      map((response: { Data?: { QueryData?: TLS26070Data[]; SumData?: TLS26070Data[]; AllData?: TLS26070Data[] }; TotalCount?: number }) => {
        this.footerData = [
          ...(response.Data?.SumData ?? []).map(r => ({ ...r, group_name: r.group_name || r.tlt_building, tlt_building: '', tlt_no: '' })),
          ...(response.Data?.AllData ?? [])
        ].map(withFooterLabel);
        return {
          Data: response.Data?.QueryData ?? [],
          TotalCount: response.TotalCount ?? 0
        };
      }),
      takeUntilDestroyed(this.destroyRef),
    );

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible']?.currentValue === true && this.rowData) {
      this.data = [];
      this.footerData = [];
      this.totalRecords = 0;
      this.columns = this.buildColumns(this.queryConditions?.tax ?? true, this.queryConditions?.reportType);
      this.queryDetail();
    }
  }

  // 沿用主查詢頁的 lastQueryBody，疊加被點擊列可用且真的對得上 TLS26070QueryRequest 篩選參數的欄位
  // （TLS26060Data 沒有 bus_type/org_id 這類代碼欄位，只有 tlt_kind 可用）
  private buildRequest(): TLS26070QueryRequest {
    const q = this.queryConditions ?? {};
    const row = this.rowData!;
    // 列資料的 tlt_kind 是櫃別名稱，需轉回 SYS1000 TLT_Kind 代碼才能當篩選參數
    const kindCode = row.tlt_kind
      ? getSYS1000Options('TLT_Kind').find(o => o.label === row.tlt_kind || o.value === row.tlt_kind)?.value
      : undefined;
    return {
      ...q,
      tlt_kind: kindCode ? [kindCode] : (q.tlt_kind ?? null),
    } as TLS26070QueryRequest;
  }

  private queryDetail(): void {
    const request = this.buildRequest();
    this.historyRequestBody = request;
    this.loading = true;
    this.detailQueryFn(request).subscribe({
      next: (res) => {
        this.data = res.Data ?? [];
        this.totalRecords = res.TotalCount ?? this.data.length;
        this.loading = false;
      },
      error: () => { this.footerData = []; this.loading = false; }
    });
  }

  // 欄位定義比照 TLS26070 現有 columns（tls26070.component.ts setColumns()）
  private buildColumns(tax: boolean, reportType?: string): ReportColumn[] {
    // 月坪效：僅月／半年／年報表顯示
    const monthly = isMonthlyReportType(reportType);
    return [
      { field: 'tlt_building', header: '館別', visible: true, align: 'left' },
      { field: 'tlt_no', header: '專櫃編號', visible: true, align: 'left' },
      { field: 'team_name', header: 'TEAM', visible: true, align: 'left' },
      { field: 'division_name', header: '組別', visible: true, align: 'left' },
      { field: 'tlt_kind', header: '櫃別', visible: true, align: 'left' },
      { field: 'bus_class_name', header: '大分類', visible: false, align: 'left' },
      { field: 'bus_sclass_name', header: '小分類', visible: true, align: 'left' },
      { field: 'tlt_name', header: '專櫃名稱', visible: true, align: 'left' },
      { field: 'preorder_amt_now', header: '比較預售金額', visible: tax, format: formatReportInt, reportType: 'integer', isTotal: true, align: 'right' },
      { field: 'preorder_namt_now', header: '比較預售金額', visible: !tax, format: formatReportInt, reportType: 'integer', isTotal: true, align: 'right' },
      { field: 'preorder_custcnt_now', header: '比較交易筆數', visible: true, isTotal: true, format: formatAmount, align: 'right' },
      { field: 'avg_ordervalue_now', header: '比較客單價', visible: tax, format: formatReportInt, reportType: 'integer', isTotal: true, align: 'right' },
      { field: 'navg_ordervalue_now', header: '比較客單價', visible: !tax, format: formatReportInt, reportType: 'integer', isTotal: true, align: 'right' },
      { field: 'preorder_amt_last', header: '基準預售金額', visible: tax, format: formatReportInt, reportType: 'integer', isTotal: true, align: 'right' },
      { field: 'preorder_namt_last', header: '基準預售金額', visible: !tax, format: formatReportInt, reportType: 'integer', isTotal: true, align: 'right' },
      { field: 'preorder_custcnt_last', header: '基準交易筆數', visible: true, isTotal: true, format: formatAmount, align: 'right' },
      { field: 'avg_ordervalue_last', header: '基準客單價', visible: tax, format: formatReportInt, reportType: 'integer', isTotal: true, align: 'right' },
      { field: 'navg_ordervalue_last', header: '基準客單價', visible: !tax, format: formatReportInt, reportType: 'integer', isTotal: true, align: 'right' },
      { field: 'Growth', header: '成長比', visible: tax, format: formatReportRate, isTotal: true, align: 'right', exportFormat: 'percentage1' },
      { field: 'nGrowth', header: '成長比', visible: !tax, format: formatReportRate, isTotal: true, align: 'right', exportFormat: 'percentage1' },
      { field: 'PerformanceDiff', header: '業績差異', visible: tax, format: formatReportInt, reportType: 'integer', isTotal: true, align: 'right' },
      { field: 'nPerformanceDiff', header: '業績差異', visible: !tax, format: formatReportInt, reportType: 'integer', isTotal: true, align: 'right' },
      { field: 'TransactionsNumber', header: '交易筆數差異', visible: true, isTotal: true, align: 'right' },
      { field: 'OrdervalueDiff', header: '客單差異', visible: tax, format: formatReportInt, reportType: 'integer', isTotal: true, align: 'right' },
      { field: 'nOrdervalueDiff', header: '客單差異', visible: !tax, format: formatReportInt, reportType: 'integer', isTotal: true, align: 'right' },
      { field: 'tlt_space', header: '營業坪數', visible: true, format: (value) => formatAmountWithDecimals(value, 2), isTotal: true, align: 'right', exportFormat: 'decimal2' },
      { field: 'MonthlyFloorEffect', header: '月坪效', visible: tax, format: formatAmount, isTotal: true, align: 'right' },
      { field: 'nMonthlyFloorEffect', header: '月坪效', visible: !tax, format: formatAmount, isTotal: true, align: 'right' }
    ];
  }
}
