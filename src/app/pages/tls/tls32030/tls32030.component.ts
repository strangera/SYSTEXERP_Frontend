import { AsyncPipe, NgFor, NgIf } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { untilDestroyed } from '@ngneat/until-destroy';
import { TranslateModule } from '@ngx-translate/core';
import { formatPercentage } from '@others/component/table/table.model';
import { formatReportInt, formatReportRate, formatReportSpace } from '@pages/tls/TLS30000/common/report-number-format.util';
import { getSYS1000Options } from '@service/system/sys1000.service';
import { BusClassItem, BusSClassItem, IDropdownItem, Option } from '@service/utility/dropdown-api.model';
import { DropdownApiService } from '@service/utility/dropdown-api.service';
import { formatAmount, formatAmountWithDecimals, ReportColumn } from '@shared/components/table-report/table-report.model';
import { FileExportService } from '@shared/service/file-export.service';
import { AccordionModule } from 'primeng/accordion';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { finalize, map, startWith } from 'rxjs';
import { CategorySelectComponent } from 'src/app/shared/biz-components/category-select/category-select.component';
import { ExportContext } from 'src/app/shared/exports/report-export.service';
import { LocationSplitPipe } from 'src/app/shared/pipes/location-split.pipe';
import { TLS32030Data, TLS32030FooterData, TLS32030Service } from '../../../service/api/tls/tls32030.service';
import { BasicQueryPageComponent } from '../../../shared/componentextends/basic-qpage/basic-query-page.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { CalendarRangeComponent } from '../../../shared/components/calendar-range/calendar-range.component';
import { CalendarComponent } from '../../../shared/components/calendar/calendar.component';
import { DropdownComponent } from '../../../shared/components/dropdown/dropdown.component';
import { MenubarComponent } from '../../../shared/components/menubar/menubar.component';
import { MultiSelectComponent } from '../../../shared/components/multi-select/multi-select.component';
import { RadiobuttonComponent } from '../../../shared/components/radiobutton/radiobutton.component';
import { TableReportComponent } from '../../../shared/components/table-report/table-report.component';
import { applyDisplayStatusVisibility } from '../TLS30000/common/report-display-status.util';


@Component({
  selector: 'app-tls32030',
  templateUrl: './tls32030.component.html',
  standalone: true,
  styles: [`
    :host ::ng-deep {

      /* ========================================
         1. TLS32030 資料列固定高度 60px
         ======================================== */
      app-table-report .p-datatable-tbody > tr,
      app-table-report .p-datatable-tbody > tr > td {
        height: 60px !important;
        min-height: 60px !important;
      }

      app-table-report .p-datatable-tbody > tr > td.data-cell {
        white-space: nowrap !important;
        word-break: normal !important;
        overflow-wrap: normal !important;
        vertical-align: middle !important;
      }

      /* ========================================
         2. 原本群組底色（保留）
         ======================================== */
      .bg-group-base {
        background-color: #e3edf4 !important;
      }

      .bg-group-compare {
        background-color: #e2f2e5 !important;
      }

      .bg-group-diff {
        background-color: #fff1e0 !important;
      }

      .bg-group-growth {
        background-color: #f3e9f7 !important;
      }

      /* ========================================
         3. 原本 Hover 效果（保留）
         ======================================== */
      .p-datatable-tbody > tr:hover > td.bg-group-base {
        background-color: #d4e3ee !important;
      }

      .p-datatable-tbody > tr:hover > td.bg-group-compare {
        background-color: #d3e9d8 !important;
      }

      .p-datatable-tbody > tr:hover > td.bg-group-diff {
        background-color: #ffe6c7 !important;
      }

      .p-datatable-tbody > tr:hover > td.bg-group-growth {
        background-color: #ebd9f2 !important;
      }
    }
  `],
  imports: [
    AsyncPipe,
    NgIf,
    NgFor,
    FormsModule,
    ReactiveFormsModule,
    TranslateModule,
    AccordionModule,
    ButtonModule,
    CheckboxModule,
    MenubarComponent,
    ButtonComponent,
    CalendarComponent,
    CalendarRangeComponent,
    DropdownComponent,
    MultiSelectComponent,
    RadiobuttonComponent,
    TableReportComponent,
    LocationSplitPipe,
    CategorySelectComponent
  ]
})
export class TLS32030Component extends BasicQueryPageComponent<TLS32030Data> implements OnInit {
  public readonly tls32030Service = inject(TLS32030Service);
  private readonly dropdown = inject(DropdownApiService);
  private readonly fileExportService = inject(FileExportService);
  queryForm = this.formBuilder.group({
    DayType: ['3' as string | null],
    BaseDateFrom: [null as Date | null, [Validators.required]],
    BaseDateTo: [null as Date | null, [Validators.required]],
    day: [null as Date | null], // 日營業報表：單一比較日期
    year: [null as Date | null],
    week: [null as number | null],
    month: [null as number | null],
    halfYear: [null as number | null],
    CompareDateFrom: [null as Date | null, [Validators.required]],
    CompareDateTo: [null as Date | null, [Validators.required]],
    CompareDay: [null as Date | null], // 日營業報表：單一基準日期
    CompareYear: [null as Date | null],
    CompareWeek: [null as number | null],
    CompareMonth: [null as number | null],
    CompareHalfYear: [null as number | null],
    // 週/月/半年/年營業報表：唯讀顯示用，值與送出查詢的 CompareDate*/BaseDate* 同源；disabled 故不參與驗證與 form.value
    ViewCompareFrom: [{ value: null as Date | null, disabled: true }],
    ViewCompareTo: [{ value: null as Date | null, disabled: true }],
    ViewBaseFrom: [{ value: null as Date | null, disabled: true }],
    ViewBaseTo: [{ value: null as Date | null, disabled: true }],
    FloorList: [""],
    AreaList: [""],
    BuildingList: [""],
    category: [null as { bus_type: string[]; bus_class: BusClassItem[]; bus_sclass: BusSClassItem[] } | null],
    TltKindList: [""],
    OrgList: [""],
    TltNoList: [""],
    TermTypeList: [null],
    AmtTaxMode: ['G'],
    ReceFilter: ['A'],
    PreSale: [false],
    ConsumerNum: [false],
    pageSize: [1000],
    pageIndex: [1], // 你將初始頁碼改為 1
    SortBy: [[{ field: 'TltNo', order: -1 }]],
  });
  data: TLS32030Data[] = [];
  footerData: TLS32030FooterData | null = null;
  totalRecords = 0;
  selectedItems: TLS32030Data[] = [];
  pdfBtnLoading = false;
  excelBtnLoading = false;
  isPreSale = this.queryForm.get('PreSale')?.value ?? false;
  isConsumerNum = this.queryForm.get('ConsumerNum')?.value ?? false;
  DayTypeOptions = [
    { value: '1', label: '日營業報表' },
    { value: '2', label: '週營業報表' },
    { value: '3', label: '月營業報表' },
    { value: '4', label: '半年營業報表' },
    { value: '5', label: '年營業報表' },
    { value: '6', label: '區間營業報表' },
  ];
  taxOptions = [{ value: 'G', label: '是' }, { value: 'N', label: '否' }];
  auditoriumOptions = this.dropdown.querySys3800();
  organizationOptions = this.dropdown.querySys3100();
  regionOptions = this.dropdown.querySys3A00();
  floorOptions = this.dropdown.querySys3900();
  commissionTypeOptions = getSYS1000Options('tlt_term_type');
  operationsOptions = getSYS1000Options('TLT_Kind');
  // 僅本頁做去重顯示：依「櫃號+標準化櫃名」分組去重、label 不含起訖日，不動共用API本身（TLS32060等其他呼叫端不受影響）
  counterCodeOptions = this.dropdown.queryTltTalentContractHistory().pipe(
    map(options => this.dedupeCounterCodeOptions(options))
  );
  // 供 onSubmit 把勾選到的talent_id對照換算回tlt_no用；counterCodeOptions 是 shareReplay(1)，這裡再訂閱一次不會多打API
  private talentContractOptions: Option[] = [];

  // 同一櫃號+標準化後同名的合約只留排序後第一筆(API本身已依生效中優先/櫃號/起始日排序)，label 改為「櫃號 - 櫃名」不含日期
  private dedupeCounterCodeOptions(options: Option[] | null): Option[] | null {
    if (!options) return options;
    const seen = new Set<string>();
    const result: Option[] = [];
    for (const opt of options) {
      const tltNo = opt['tlt_no'] ?? '';
      const tltName = opt['tlt_name'] ?? '';
      const normalizedName = String(tltName).replace(/\s+/g, '');
      const key = `${tltNo}__${normalizedName}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ ...opt, label: `${tltNo} - ${tltName}` });
    }
    return result;
  }
  ReceFilterOptions = [
    { value: 'A', label: '全部' },
    { value: 'Y', label: '是' },
    { value: 'N', label: '否' }
  ];
  monthOptions = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `${i + 1} 月` }));
  weekOptions: { value: number, label: string }[] = [];
  halfYearOptions = [{ value: 1, label: '上半年' }, { value: 2, label: '下半年' }];
  // 總計列(footerData)的坪數/月坪效/月坪貢獻不顯示，與匯出一致；明細列照常格式化
  private readonly blankInGrandTotal = (fmt: (value: number) => string) =>
    (value: number, _rowIndex?: number, row?: unknown): string => row === this.footerData ? '' : fmt(value);

  private readonly monthFmt = this.blankInGrandTotal((value) => formatAmountWithDecimals(value, 0));
  private readonly monthPctFmt = this.blankInGrandTotal(formatReportRate);
  // 月坪效/月坪貢獻欄位只在「上次查詢」的報表類型為月/半年/年時顯示，不跟著目前單選鈕變動
  private monthSpaceVisible = false;
  private static readonly MONTH_SPACE_FIELDS = [
    'Comp_MonthSpaceEff', 'Comp_MonthSpaceContrib', 'Base_MonthSpaceEff', 'Base_MonthSpaceContrib',
    'Diff_MonthSpaceEff', 'Diff_MonthSpaceContrib', 'Growth_MonthSpaceEffPct', 'Growth_MonthSpaceContribPct',
  ];

  columns: ReportColumn[] = [
    { field: 'building_desc', header: '館別', align: 'left' },
    { field: 'Org_Name', header: '組織', align: 'left' },
    { field: 'SYS_Name', header: '櫃別', align: 'left' },
    { field: 'TltNo', header: '專櫃編號', align: 'left' },
    { field: 'TltName', header: '專櫃名稱', align: 'left' },

    { field: 'Comp_LocationNo', header: '位置編號', align: 'left', groupField: '比較' },
    { field: 'Comp_Space', header: '坪數', align: 'right', groupField: '比較', format: this.blankInGrandTotal(formatReportSpace), exportFormat: 'decimal2' },
    { field: 'Comp_SaleAmt', header: '銷售總金額', align: 'right', groupField: '比較', format: formatReportInt, reportType: 'integer' },
    { field: 'Comp_TxnCnt', header: '交易筆數', align: 'right', groupField: '比較', format: formatAmount },
    { field: 'Comp_Target', header: '目標', align: 'right', width: '75px', groupField: '比較', format: formatReportInt, reportType: 'integer' },
    { field: 'Comp_MonthSpaceEff', header: '月坪效', align: 'right', groupField: '比較', format: this.monthFmt, visible: false },
    { field: 'Comp_MonthSpaceContrib', header: '月坪貢獻', align: 'right', groupField: '比較', format: this.monthFmt, visible: false },
    { field: 'Comp_AchieveRate', header: '達成率', exportFormat: 'percentage1', align: 'right', groupField: '比較', format: formatReportRate },
    { field: 'Comp_AvgTicket', header: '客單價', align: 'right', groupField: '比較', format: formatReportInt, reportType: 'integer' },
    { field: 'Comp_PrePerformance', header: '預售實績', align: 'right', groupField: '比較', format: formatReportInt, reportType: 'integer', visible: this.isPreSale },
    { field: 'Comp_ConsumerNum', header: '消費人數', align: 'right', groupField: '比較', format: formatAmount, visible: this.isConsumerNum },
    { field: 'Comp_ConsumerOrder', header: '消費客單', align: 'right', groupField: '比較', format: formatReportInt, reportType: 'integer', visible: this.isConsumerNum },
    { field: 'Base_LocationNo', header: '位置編號', align: 'left', groupField: '基準' },
    { field: 'Base_Space', header: '坪數', align: 'right', groupField: '基準', format: this.blankInGrandTotal(formatReportSpace), exportFormat: 'decimal2' },
    { field: 'Base_SaleAmt', header: '銷售總金額', align: 'right', groupField: '基準', format: formatReportInt, reportType: 'integer' },
    { field: 'Base_TxnCnt', header: '交易筆數', align: 'right', groupField: '基準', format: formatAmount },
    { field: 'Base_Target', header: '目標', align: 'right', width: '75px', groupField: '基準', format: formatReportInt, reportType: 'integer' },
    { field: 'Base_MonthSpaceEff', header: '月坪效', align: 'right', groupField: '基準', format: this.monthFmt, visible: false },
    { field: 'Base_MonthSpaceContrib', header: '月坪貢獻', align: 'right', groupField: '基準', format: this.monthFmt, visible: false },
    { field: 'Base_AchieveRate', header: '達成率', exportFormat: 'percentage1', align: 'right', groupField: '基準', format: formatReportRate },
    { field: 'Base_AvgTicket', header: '客單價', align: 'right', groupField: '基準', format: formatReportInt, reportType: 'integer' },
    { field: 'Base_PrePerformance', header: '預售實績', align: 'right', groupField: '基準', format: formatReportInt, reportType: 'integer', visible: this.isPreSale },
    { field: 'Base_ConsumerNum', header: '消費人數', align: 'right', groupField: '基準', format: formatAmount, visible: this.isConsumerNum },
    { field: 'Base_ConsumerOrder', header: '消費客單', align: 'right', groupField: '基準', format: formatReportInt, reportType: 'integer', visible: this.isConsumerNum },
    { field: 'Diff_SaleAmt', header: '銷售總金額', align: 'right', groupField: '差異', format: formatReportInt, reportType: 'integer' },
    { field: 'Diff_TxnCnt', header: '交易筆數', align: 'right', groupField: '差異', format: formatAmount },
    { field: 'Diff_Target', header: '目標', width: '75px', align: 'right', groupField: '差異', format: formatReportInt, reportType: 'integer' },
    { field: 'Diff_MonthSpaceEff', header: '月坪效', align: 'right', groupField: '差異', format: this.monthFmt, visible: false },
    { field: 'Diff_MonthSpaceContrib', header: '月坪貢獻', align: 'right', groupField: '差異', format: this.monthFmt, visible: false },
    { field: 'Diff_AchieveRate', header: '達成率', exportFormat: 'percentage1', align: 'right', groupField: '差異', format: formatReportRate },
    { field: 'Diff_AvgTicket', header: '客單價', align: 'right', groupField: '差異', format: formatReportInt, reportType: 'integer' },
    { field: 'Diff_PrePerformance', header: '預售實績', align: 'right', groupField: '差異', format: formatReportInt, reportType: 'integer', visible: this.isPreSale },
    { field: 'Diff_ConsumerNum', header: '消費人數', align: 'right', groupField: '差異', format: formatAmount, visible: this.isConsumerNum },
    { field: 'Diff_ConsumerOrder', header: '消費客單', align: 'right', groupField: '差異', format: formatReportInt, reportType: 'integer', visible: this.isConsumerNum },
    { field: 'Growth_SaleAmtPct', header: '銷售總金額', exportFormat: 'percentage1', align: 'right', groupField: '成長率', format: formatReportRate },
    { field: 'Growth_TxnCntPct', header: '交易筆數', exportFormat: 'percentage1', align: 'right', groupField: '成長率', format: formatReportRate },
    { field: 'Growth_TargetPct', header: '營業目標(預算)', exportFormat: 'percentage1', align: 'right', groupField: '成長率', format: formatReportRate },
    { field: 'Growth_MonthSpaceEffPct', header: '月坪效', exportFormat: 'percentage1', align: 'right', groupField: '成長率', format: this.monthPctFmt, visible: false },
    { field: 'Growth_MonthSpaceContribPct', header: '月坪貢獻', exportFormat: 'percentage1', align: 'right', groupField: '成長率', format: this.monthPctFmt, visible: false },
    { field: 'Growth_AchieveRatePct', header: '達成率', exportFormat: 'percentage1', align: 'right', groupField: '成長率', format: formatReportRate },
    { field: 'Growth_AvgTicketPct', header: '客單價', exportFormat: 'percentage1', align: 'right', groupField: '成長率', format: formatReportRate },
    { field: 'Growth_PrePerformancePct', header: '預售實績', exportFormat: 'percentage1', align: 'right', groupField: '成長率', format: formatReportRate, visible: this.isPreSale },
    { field: 'Growth_ConsumerNumPct', header: '消費人數', exportFormat: 'percentage1', align: 'right', groupField: '成長率', format: formatReportRate, visible: this.isConsumerNum },
    { field: 'Growth_ConsumerOrderPct', header: '消費客單', exportFormat: 'percentage1', align: 'right', groupField: '成長率', format: formatReportRate, visible: this.isConsumerNum },
  ];
  columnGroup = [
    { header: '基準', field: '基準' },
    { header: '比較', field: '比較' },
    { header: '差異', field: '差異' },
    { header: '成長率', field: '成長率' }
  ];
  private formatListForBackend(list: any[] | string | null | undefined): string | null {
    if (Array.isArray(list) && list.length > 0) return list.map(x => String(x)).join(',');
    if (typeof list === 'string' && list.trim() !== '') return list;
    return null;
  }

  // 把勾選到的talent_id(下拉每筆合約獨立選項)對照本次下拉結果換算回對應tlt_no並去重
  private mapTalentIdsToTltNoList(talentIds: any): string | null {
    const ids: any[] = Array.isArray(talentIds) ? talentIds : [];
    const tltNos = ids
      .map(id => this.talentContractOptions.find(opt => opt.value === id)?.['tlt_no'])
      .filter((tltNo): tltNo is string => !!tltNo);
    const unique = Array.from(new Set(tltNos));
    return unique.length > 0 ? unique.join(',') : null;
  }
  // 共通匯出（table-report 齒輪旁的 PDF/Excel）標題下方要印的查詢條件文字，每次查詢成功送出時重組
  exportContext: ExportContext = {};
  private queryConditionTexts: string[] = [];
  private buildingItems: IDropdownItem[] = [];
  private floorItems: IDropdownItem[] = [];
  private regionItems: IDropdownItem[] = [];
  private orgOptions: Option[] = [];
  private busTypeOptions: Option[] = [];

  private toList(value: unknown): string[] {
    if (Array.isArray(value)) return value.map(String);
    if (typeof value === 'string' && value.trim() !== '') return value.split(',').map(s => s.trim()).filter(s => s !== '');
    return [];
  }

  private joinLabels(values: string[], labelOf: (value: string) => string | undefined): string {
    return Array.from(new Set(values.map(v => labelOf(v) ?? v))).join(', ');
  }

  private buildConditionTexts(formValue: ReturnType<TLS32030Component['queryForm']['getRawValue']>, body: { CompareDateFrom: string | null; CompareDateTo: string | null; BaseDateFrom: string | null; BaseDateTo: string | null }): string[] {
    const texts = [`日期條件：(比較) 從 ${body.CompareDateFrom} 到 ${body.CompareDateTo} | (基準) 從 ${body.BaseDateFrom} 到 ${body.BaseDateTo}`];
    const add = (title: string, text: string) => { if (text) texts.push(`${title}：${text}`); };
    const optionLabel = (options: Option[], value: string) => options.find(o => String(o.value) === value)?.label;
    const cat = formValue.category;

    add('館別', this.joinLabels(this.toList(formValue.BuildingList), v => this.buildingItems.find(i => i.No === v)?.Name));
    add('樓層', this.joinLabels(this.toList(formValue.FloorList), v => this.floorItems.find(i => i.No === v)?.Name));
    add('區域', this.joinLabels(this.toList(formValue.AreaList), v => this.regionItems.find(i => i.No === v)?.Name));
    add('大分類', this.joinLabels(this.toList(cat?.bus_type), v => this.busTypeOptions.find(o => o['No'] === v || String(o.value) === v)?.label));
    add('中分類', this.joinLabels((cat?.bus_class ?? []).map(c => c.No), no => {
      const item = cat?.bus_class.find(c => c.No === no);
      return item ? [item.bus_type_name, item.Name].filter(Boolean).join(' > ') : undefined;
    }));
    add('小分類', this.joinLabels((cat?.bus_sclass ?? []).map(s => s.No), no => {
      const item = cat?.bus_sclass.find(s => s.No === no);
      return item ? [item.bus_type_name, item.bus_class_name, item.Name].filter(Boolean).join(' > ') : undefined;
    }));
    add('櫃別', this.joinLabels(this.toList(formValue.TltKindList), v => optionLabel(this.operationsOptions, v)));
    add('抽成別', this.joinLabels(this.toList(formValue.TermTypeList), v => optionLabel(this.commissionTypeOptions, v)));
    add('組織', this.joinLabels(this.toList(formValue.OrgList), v => optionLabel(this.orgOptions, v)));
    add('專櫃', this.joinLabels(this.toList(formValue.TltNoList), v => optionLabel(this.talentContractOptions, v)));
    add('銷售金額是否含稅', this.taxOptions.find(o => o.value === formValue.AmtTaxMode)?.label ?? '');
    add('是否開立業主發票', this.ReceFilterOptions.find(o => o.value === formValue.ReceFilter)?.label ?? '');
    return texts;
  }

  // 顯示狀態勾選後欄位會即時增減，所以不併入查詢當下的文字，匯出前依目前勾選狀態補上
  private refreshExportContext(): void {
    if (this.queryConditionTexts.length === 0) return;
    const status = [
      this.queryForm.controls.PreSale.value === true ? '預售' : '',
      this.queryForm.controls.ConsumerNum.value === true ? '消費人數' : '',
    ].filter(s => s !== '').join('、');
    this.exportContext = { conditionTexts: status ? [...this.queryConditionTexts, `顯示狀態：${status}`] : this.queryConditionTexts };
  }

  ngOnInit(): void {
    this.initializePage('TLS32030', 'tls/tls32030', this.queryForm, f => this.onSubmit(f));
    this.counterCodeOptions.pipe(untilDestroyed(this)).subscribe(options => {
      this.talentContractOptions = options || [];
    });
    this.auditoriumOptions.pipe(untilDestroyed(this)).subscribe(items => this.buildingItems = items ?? []);
    this.floorOptions.pipe(untilDestroyed(this)).subscribe(items => this.floorItems = items ?? []);
    this.regionOptions.pipe(untilDestroyed(this)).subscribe(items => this.regionItems = items ?? []);
    this.organizationOptions.pipe(untilDestroyed(this)).subscribe(options => this.orgOptions = options ?? []);
    this.dropdown.queryTltBusType().pipe(untilDestroyed(this)).subscribe(options => this.busTypeOptions = options ?? []);
    const exportGroupColors: Record<string, string> = { 比較: '#e2f2e5', 基準: '#e3edf4', 差異: '#fff1e0', 成長率: '#f3e9f7' };
    this.columns = this.columns.map((col): ReportColumn => ({
      ...col,
      exportBgColor: col.groupField ? exportGroupColors[col.groupField] : undefined,
      cellClass: (row: TLS32030Data, field?: string) => {
        const groupClass = this.groupBgClass(col.groupField);
        return this.isPartialPeriod(row, field) ? `${groupClass} text-red-500` : groupClass;
      },
      // 確保如果有個別欄位自己寫的 format，就優先用它自己的（位置編號需要這行生效）
      format: col.format ? col.format : undefined
    }));
    this.setWeekOptions(this.queryForm.controls.year.value);
    this.queryForm.controls.DayType.valueChanges.pipe(startWith(this.queryForm.controls.DayType.value), untilDestroyed(this)).subscribe(type => {
      // 【修改】切換 DayType 時，純粹清空所有輔助與日期欄位，不給予任何預設值
      this.queryForm.controls.day.setValue(null, { emitEvent: false });
      this.queryForm.controls.CompareDay.setValue(null, { emitEvent: false });
      this.queryForm.controls.year.setValue(null, { emitEvent: false });
      this.queryForm.controls.week.setValue(null, { emitEvent: false });
      this.queryForm.controls.month.setValue(null, { emitEvent: false });
      this.queryForm.controls.halfYear.setValue(null, { emitEvent: false });

      this.queryForm.controls.CompareYear.setValue(null, { emitEvent: false });
      this.queryForm.controls.CompareWeek.setValue(null, { emitEvent: false });
      this.queryForm.controls.CompareMonth.setValue(null, { emitEvent: false });
      this.queryForm.controls.CompareHalfYear.setValue(null, { emitEvent: false });

      this.queryForm.controls.BaseDateFrom.setValue(null, { emitEvent: false });
      this.queryForm.controls.BaseDateTo.setValue(null, { emitEvent: false });
      this.queryForm.controls.CompareDateFrom.setValue(null, { emitEvent: false });
      this.queryForm.controls.CompareDateTo.setValue(null, { emitEvent: false });
      this.setViewRanges(null, null);
      if (type === '2') this.setWeekOptions(null);
    });
    // 訂閱欄位變化後重新計算區間（若有值才計算）
    this.queryForm.controls.day.valueChanges.pipe(untilDestroyed(this)).subscribe(() => this.calculateDateRanges(this.queryForm.controls.DayType.value));
    this.queryForm.controls.CompareDay.valueChanges.pipe(untilDestroyed(this)).subscribe(() => this.calculateDateRanges(this.queryForm.controls.DayType.value));
    this.queryForm.controls.year.valueChanges.pipe(untilDestroyed(this)).subscribe(year => {
      this.setWeekOptions(year);
      this.calculateDateRanges(this.queryForm.controls.DayType.value);
    });
    this.queryForm.controls.week.valueChanges.pipe(untilDestroyed(this)).subscribe(() => this.calculateDateRanges(this.queryForm.controls.DayType.value));
    this.queryForm.controls.month.valueChanges.pipe(untilDestroyed(this)).subscribe(() => this.calculateDateRanges(this.queryForm.controls.DayType.value));
    this.queryForm.controls.halfYear.valueChanges.pipe(untilDestroyed(this)).subscribe(() => this.calculateDateRanges(this.queryForm.controls.DayType.value));

    this.queryForm.controls.CompareYear.valueChanges.pipe(untilDestroyed(this)).subscribe(() => this.calculateDateRanges(this.queryForm.controls.DayType.value));
    this.queryForm.controls.CompareWeek.valueChanges.pipe(untilDestroyed(this)).subscribe(() => this.calculateDateRanges(this.queryForm.controls.DayType.value));
    this.queryForm.controls.CompareMonth.valueChanges.pipe(untilDestroyed(this)).subscribe(() => this.calculateDateRanges(this.queryForm.controls.DayType.value));
    this.queryForm.controls.CompareHalfYear.valueChanges.pipe(untilDestroyed(this)).subscribe(() => this.calculateDateRanges(this.queryForm.controls.DayType.value));
    this.queryForm.get('PreSale')?.valueChanges.pipe(untilDestroyed(this)).subscribe((val) => {
      this.setColumns();
      if (this.historyRequestBody) {
        this.historyRequestBody.PreSale = val === true;
      }
      this.refreshExportContext();
    });

    this.queryForm.get('ConsumerNum')?.valueChanges.pipe(untilDestroyed(this)).subscribe((val) => {
      this.setColumns();
      if (this.historyRequestBody) {
        this.historyRequestBody.ConsumerNum = val === true;
      }
      this.refreshExportContext();
    });
  }
  historyRequestBody: any | null = null;
  onExportPDF() {
    if (!this.historyRequestBody) {
      this.messageService.warnBubble('請先執行查詢以產生報表。');
      return;
    }
    const export$ = this.tls32030Service.ExportTLS32030PDF(this.historyRequestBody as any);
    this.fileExportService.executeFileExport(export$.pipe(untilDestroyed(this)), '.pdf', (isLoading) => this.pdfBtnLoading = isLoading).subscribe();
  }
  onExportXLSX() {
    if (!this.historyRequestBody) {
      this.messageService.warnBubble('請先執行查詢以產生報表。');
      return;
    }
    const export$ = this.tls32030Service.ExportTLS32030Excel(this.historyRequestBody as any);
    this.fileExportService.executeFileExport(export$.pipe(untilDestroyed(this)), '.xlsx', (isLoading) => this.excelBtnLoading = isLoading).subscribe();
  }
  setWeekOptions(year: Date | null): void {
    if (!year) {
      this.weekOptions = [];
      return;
    }
    const maxWeeks = 53;
    this.weekOptions = Array.from({ length: maxWeeks }, (_, i) => ({ value: i + 1, label: `第 ${i + 1} 週` }));
    if (this.queryForm.controls.week.value && this.queryForm.controls.week.value > maxWeeks) {
      this.queryForm.controls.week.setValue(null, { emitEvent: false });
    }
  }

  calculateDateRanges(type: string | null): void {
    if (!type) return;

    let compareRange: { from: Date, to: Date } | null = null;
    let baseRange: { from: Date, to: Date } | null = null;

    // 1. 日營業報表 (DayType === '1')
    if (type === '1') {
      const compareDay = this.queryForm.controls.day.value;          // 左邊UI: 比較
      const baseDay = this.queryForm.controls.CompareDay.value;       // 右邊UI: 基準

      if (compareDay) compareRange = { from: compareDay, to: compareDay };
      if (baseDay) baseRange = { from: baseDay, to: baseDay };

      this.queryForm.controls.CompareDateFrom.setValue(compareRange?.from || null, { emitEvent: false });
      this.queryForm.controls.CompareDateTo.setValue(compareRange?.to || null, { emitEvent: false });
      this.queryForm.controls.BaseDateFrom.setValue(baseRange?.from || null, { emitEvent: false });
      this.queryForm.controls.BaseDateTo.setValue(baseRange?.to || null, { emitEvent: false });
      return;
    }

    // 2. 週/月/半年/年 營業報表 (DayType 2 ~ 5)
    const compareYear = this.queryForm.controls.year.value;           // 左邊UI: 比較
    const compareWeek = this.queryForm.controls.week.value;
    const compareMonth = this.queryForm.controls.month.value;
    const compareHalfYear = this.queryForm.controls.halfYear.value;

    const baseYear = this.queryForm.controls.CompareYear.value;       // 右邊UI: 基準
    const baseWeek = this.queryForm.controls.CompareWeek.value;
    const baseMonth = this.queryForm.controls.CompareMonth.value;
    const baseHalfYear = this.queryForm.controls.CompareHalfYear.value;

    // 左右兩側各自獨立計算：年度未選或被清除時該側為 null，不殘留舊值
    const rangeOf = (year: Date | null, week: number | null, month: number | null, halfYear: number | null) => {
      if (!year) return null;
      const yearNum = year.getFullYear();
      switch (type) {
        case '2': return week ? this.getWeekRange(yearNum, week) : null;
        case '3': return month ? this.getMonthRange(yearNum, month) : null;
        case '4': return halfYear ? this.getHalfYearRange(yearNum, halfYear) : null;
        case '5': return this.getYearRange(yearNum);
        default: return null;
      }
    };
    compareRange = rangeOf(compareYear, compareWeek, compareMonth, compareHalfYear);
    baseRange = rangeOf(baseYear, baseWeek, baseMonth, baseHalfYear);

    // 正確對齊賦值：左邊算出的塞給 Compare，右邊算出的塞給 Base
    this.queryForm.controls.CompareDateFrom.setValue(compareRange?.from || null, { emitEvent: false });
    this.queryForm.controls.CompareDateTo.setValue(compareRange?.to || null, { emitEvent: false });
    this.queryForm.controls.BaseDateFrom.setValue(baseRange?.from || null, { emitEvent: false });
    this.queryForm.controls.BaseDateTo.setValue(baseRange?.to || null, { emitEvent: false });
    this.setViewRanges(compareRange, baseRange);
  }

  private setViewRanges(compareRange: { from: Date, to: Date } | null, baseRange: { from: Date, to: Date } | null): void {
    this.queryForm.controls.ViewCompareFrom.setValue(compareRange?.from ?? null, { emitEvent: false });
    this.queryForm.controls.ViewCompareTo.setValue(compareRange?.to ?? null, { emitEvent: false });
    this.queryForm.controls.ViewBaseFrom.setValue(baseRange?.from ?? null, { emitEvent: false });
    this.queryForm.controls.ViewBaseTo.setValue(baseRange?.to ?? null, { emitEvent: false });
  }

  private getMonthRange(yearNum: number, month: number): { from: Date, to: Date } | null {
    if (month < 1) return this.getMonthRange(yearNum - 1, 12);
    if (month > 12) return this.getMonthRange(yearNum + 1, 1);
    const dateFrom = new Date(yearNum, month - 1, 1);
    const dateTo = new Date(yearNum, month, 0);
    return { from: dateFrom, to: dateTo };
  }

  private getHalfYearRange(yearNum: number, halfYear: number): { from: Date, to: Date } | null {
    let dateFrom: Date;
    let dateTo: Date;
    if (halfYear === 1) {
      dateFrom = new Date(yearNum, 0, 1);
      dateTo = new Date(yearNum, 6, 0);
    } else if (halfYear === 2) {
      dateFrom = new Date(yearNum, 6, 1);
      dateTo = new Date(yearNum, 12, 0);
    } else {
      return null;
    }
    return { from: dateFrom, to: dateTo };
  }

  private getYearRange(yearNum: number): { from: Date, to: Date } | null {
    const dateFrom = new Date(yearNum, 0, 1);
    const dateTo = new Date(yearNum + 1, 0, 0);
    return { from: dateFrom, to: dateTo };
  }

  private getWeekRange(yearNum: number, week: number): { from: Date, to: Date } | null {
    if (week < 1) return this.getPreviousYearLastWeekRange(yearNum - 1);
    const jan4 = new Date(yearNum, 0, 4);
    const dayOfWeek = jan4.getDay() === 0 ? 7 : jan4.getDay();
    const firstMonday = new Date(jan4);
    firstMonday.setDate(jan4.getDate() - dayOfWeek + 1);
    const dateFrom = new Date(firstMonday);
    dateFrom.setDate(firstMonday.getDate() + (week - 1) * 7);
    const dateTo = new Date(dateFrom);
    dateTo.setDate(dateFrom.getDate() + 6);
    return { from: dateFrom, to: dateTo };
  }

  private getPreviousYearLastWeekRange(yearNum: number): { from: Date, to: Date } | null {
    const jan4NextYear = new Date(yearNum + 1, 0, 4);
    const dayOfWeekNextYear = jan4NextYear.getDay() === 0 ? 7 : jan4NextYear.getDay();
    const firstMondayNextYear = new Date(jan4NextYear);
    firstMondayNextYear.setDate(jan4NextYear.getDate() - dayOfWeekNextYear + 1);
    const dateFrom = new Date(firstMondayNextYear);
    dateFrom.setDate(firstMondayNextYear.getDate() - 7);
    const dateTo = new Date(dateFrom);
    dateTo.setDate(dateFrom.getDate() + 6);
    return { from: dateFrom, to: dateTo };
  }
  onSubmit(form: any): void {
    this.handleSubmit(form, () => {
      const formValue = form.getRawValue();
      const pad = (n: number) => n.toString().padStart(2, '0');
      const formatDate = (value: any): string | null => {
        if (!value) return null;
        const d = value instanceof Date ? value : new Date(value);
        if (isNaN(d.getTime())) return null;
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      };
      // 分類條件：與 TLS32020 一致，統一交由 app-category-select 維護大/中/小分類的連動關係，
      // 送出時再依代碼組成後端既有的逗號分隔字串格式。
      const cat = formValue.category || { bus_type: [], bus_class: [], bus_sclass: [] };
      const body = {
        PageSize: formValue.PageSize ?? formValue.pageSize ?? 0,
        PageIndex: formValue.PageIndex ?? formValue.pageIndex ?? 0,
        OrderBy: formValue.OrderBy ?? formValue.orderBy ?? 'ID',
        Offset: formValue.Offset ?? formValue.offset ?? 0,
        SortBy: formValue.SortBy ?? [{ field: formValue.OrderBy ?? formValue.orderBy ?? 'ID', order: 0 }],
        BaseDateFrom: formatDate(formValue.BaseDateFrom),
        BaseDateTo: formatDate(formValue.BaseDateTo),
        CompareDateFrom: formatDate(formValue.CompareDateFrom),
        CompareDateTo: formatDate(formValue.CompareDateTo),
        AmtTaxMode: formValue.AmtTaxMode ?? null,
        ReceFilter: formValue.ReceFilter ?? null,
        FloorList: this.formatListForBackend(formValue.FloorList),
        AreaList: this.formatListForBackend(formValue.AreaList),
        BusTypeList: this.formatListForBackend(cat.bus_type),
        BusClassList: this.formatListForBackend(cat.bus_class?.map((c: BusClassItem) => c.No)),
        BusSClassList: this.formatListForBackend(cat.bus_sclass?.map((s: BusSClassItem) => s.No)),
        TltKindList: this.formatListForBackend(formValue.TltKindList),
        OrgList: this.formatListForBackend(formValue.OrgList),
        TltNoList: this.mapTalentIdsToTltNoList(formValue.TltNoList),
        TermTypeList: this.formatListForBackend(formValue.TermTypeList),
        BuildingList: this.formatListForBackend(formValue.BuildingList),
        PreSale: formValue.PreSale === true,
        ConsumerNum: formValue.ConsumerNum === true,
        DayType: formValue.DayType ?? null,
      };

      this.historyRequestBody = body;
      const showMonthSpace = ['3', '4', '5'].includes(formValue.DayType ?? '');
      this.tls32030Service.queryTLS32030(body as any).pipe(untilDestroyed(this), finalize(() => this.loading = false)).subscribe((res) => {
        this.setMonthSpaceColumnsVisible(showMonthSpace);
        this.data = res.Data ?? [];
        this.footerData = res.footerData ?? null;
        this.totalRecords = res.TotalCount ?? this.data.length;
        this.queryConditionTexts = this.buildConditionTexts(formValue, body);
        this.refreshExportContext();
      });
    });
  }

  private groupBgClass(groupField?: string): string {
    switch (groupField) {
      case '基準': return 'bg-group-base';
      case '比較': return 'bg-group-compare';
      case '差異': return 'bg-group-diff';
      case '成長率': return 'bg-group-growth';
      default: return '';
    }
  }

  // 月/半年/年報表(以上次查詢類型為準)，基準或比較任一期間營業期間不足的明細列整列標紅；總計列不標
  private isPartialPeriod(row: TLS32030Data, field?: string): boolean {
    return this.monthSpaceVisible && field !== 'footer' && (row.Base_IsPartialPeriod === true || row.Comp_IsPartialPeriod === true);
  }

  private setMonthSpaceColumnsVisible(visible: boolean): void {
    this.monthSpaceVisible = visible;
    this.columns = this.columns.map(col => TLS32030Component.MONTH_SPACE_FIELDS.includes(col.field) ? { ...col, visible } : col);
  }

  setColumns() {
    this.columns = applyDisplayStatusVisibility(this.columns, {
      preSale: this.queryForm.get('PreSale')?.value === true,
      consumerNum: this.queryForm.get('ConsumerNum')?.value === true,
      preSaleField: ['Comp_PrePerformance', 'Base_PrePerformance', 'Diff_PrePerformance', 'Growth_PrePerformancePct'],
      consumerNumFields: [
        'Comp_ConsumerNum', 'Base_ConsumerNum', 'Diff_ConsumerNum', 'Growth_ConsumerNumPct',
        'Comp_ConsumerOrder', 'Base_ConsumerOrder', 'Diff_ConsumerOrder', 'Growth_ConsumerOrderPct',
      ],
    });
  }
}
