import { AsyncPipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { QueryASS13050Request } from '@pages/ass/ass13050/ass13050.model';
import { ASS13070Service } from '@service/api/ass/ass13070.service';
import { Option } from '@service/utility/dropdown-api.model';
import { DropdownApiService } from '@service/utility/dropdown-api.service';
import { BasicQueryPageComponent } from '@shared/componentextends/basic-qpage/basic-query-page.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { DropdownRangeComponent } from '@shared/components/dropdown-range/dropdown-range.component';
import { DropdownComponent } from '@shared/components/dropdown/dropdown.component';
import { MenubarComponent } from '@shared/components/menubar/menubar.component';
import { MultiSelectComponent } from '@shared/components/multi-select/multi-select.component';
import { TableReportComponent } from '@shared/components/table-report/table-report.component';
import { formatAmount, formatDate, ReportColumn } from '@shared/components/table-report/table-report.model';
import { removeEmptyValues } from '@shared/utils/object-utils';
import { AccordionModule } from 'primeng/accordion';
import { forkJoin } from 'rxjs';
import { ASS13070_EXCLUDED_ASSET_STATUS, ASS13070HandoverRow, ASS13070QueryRequest } from './ass13070.model';

/** 3.1.3.7 財產保管單位設定／移轉作業（查詢）— 已整併 ASS13050 移轉交接表功能 */
@Component({
  selector: 'app-ass13070',
  templateUrl: './ass13070.component.html',
  standalone: true,
  imports: [
    AsyncPipe,
    AccordionModule,
    FormsModule,
    ReactiveFormsModule,
    TranslateModule,
    ButtonComponent,
    DropdownComponent,
    DropdownRangeComponent,
    MultiSelectComponent,
    MenubarComponent,
    TableReportComponent,
  ],
})
export class ASS13070Component extends BasicQueryPageComponent<ASS13070HandoverRow> implements OnInit {
  public readonly service = inject(ASS13070Service);
  private readonly dropdownApi = inject(DropdownApiService);
  private readonly destroyRef = inject(DestroyRef);

  public readonly queryForm = this.formBuilder.group({
    /** 資產編號(連號)起 */
    ASSET_ID_S: new FormControl<string | null>(null),
    /** 資產編號(連號)迄 */
    ASSET_ID_E: new FormControl<string | null>(null),
    /** 資產編號(多筆) */
    ASSET_ID_LIST: new FormControl<string[] | null>(null),
    HOLD_ORG_ID: new FormControl<string | null>(null),
    USE_ORG_ID: new FormControl<string | null>(null),
  });

  public readonly tableData = signal<ASS13070HandoverRow[]>([]);
  public readonly totalRecords = signal<number>(0);
  public readonly tableLoading = signal<boolean>(false);
  public selectedItems: ASS13070HandoverRow[] = [];

  /** 財產編號下拉（SP_FAASSETChooseListQuery 只回 ASSET_STATUS 1/7，已不含報廢/變賣） */
  readonly assetOptions$ = this.dropdownApi.queryFAASSETChooseList_DropDownList();
  readonly orgOptions$ = this.dropdownApi.querySys3100();
  /** 資產編號（已排序），供連號區間展開用 */
  private assetIds: string[] = [];

  public readonly columns: ReportColumn[] = [
    { field: 'DEPRE_YN_NAME', header: '財產類型' },
    { field: 'SUBPOENA_ID', header: '進貨單號' },
    { field: 'ASSET_ID', header: '資產編號' },
    { field: 'GET_DATE', header: '購入日期', format: formatDate },
    {
      field: 'GOODS_NAME',
      header: '品項',
      format: (_v, _i, row: ASS13070HandoverRow) => row?.GOODS_NAME ?? row?.GOODS_ID ?? '',
    },
    { field: 'QTY', header: '數量' },
    { field: 'UNIT_NAME', header: '單位' },
    { field: 'ASSET_STATUS_NAME', header: '資產狀態' },
    { field: 'FIR_GET_COST', header: '原購入金額', format: formatAmount },
    { field: 'ORI_ORG_NAME', header: '原保管單位' },
    { field: 'ORI_EMP_NAME', header: '原保管人' },
    { field: 'ORI_USE_ORG_NAME', header: '原使用單位' },
    { field: 'ORI_USE_EMP_NAME', header: '原使用人' },
  ];

  ngOnInit(): void {
    this.initializePage('ASS13070', 'ass/ass13070cru', this.queryForm, () => this.onSubmit());
    this.assetOptions$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((opts: Option[] | null) => {
      this.assetIds = (opts ?? [])
        .map(o => String(o.value ?? ''))
        .filter(v => v !== '')
        .sort();
    });
  }

  /** 連號區間 + 多筆勾選 合併後的資產編號清單（空陣列 = 不限制） */
  private resolveAssetIds(): string[] {
    const raw = this.queryForm.getRawValue();
    const result = new Set<string>(raw.ASSET_ID_LIST ?? []);
    const start = raw.ASSET_ID_S;
    const end = raw.ASSET_ID_E;
    if (start || end) {
      const from = start ?? end ?? '';
      const to = end ?? start ?? '';
      // assetIds 來源已排除報廢(4)/變賣(5)，連號不會帶入這兩種資產
      this.assetIds.filter(id => id >= from && id <= to).forEach(id => result.add(id));
    }
    return [...result];
  }

  public onSubmit(): void {
    const raw = this.queryForm.getRawValue();
    const assetIds = this.resolveAssetIds();
    const hasRange = !!(raw.ASSET_ID_S || raw.ASSET_ID_E);

    if (!hasRange && assetIds.length === 0 && !raw.HOLD_ORG_ID && !raw.USE_ORG_ID) {
      this.messageService.warnBubble('請至少輸入一項查詢條件');
      return;
    }
    if (hasRange && assetIds.length === 0) {
      this.messageService.warnBubble('資產編號區間內查無可移轉的資產');
      return;
    }

    this.handleSubmit(this.queryForm, () => {
      const body = removeEmptyValues({
        HOLD_ORG_ID: raw.HOLD_ORG_ID || undefined,
        USE_ORG_ID: raw.USE_ORG_ID || undefined,
        // 單筆時直接交給後端過濾（LIKE），多筆時一次撈回再於前端比對
        ASSET_ID: assetIds.length === 1 ? assetIds[0] : undefined,
        PageSize: 10000,
        PageIndex: 1,
      }) as QueryASS13050Request;

      this.tableLoading.set(true);
      this.queryStateService.setQueryState(this.ProgNo, raw);

      // queryASS13050 提供原保管/原使用/資產狀態；財產類型、進貨單號、購入日期由 queryASS13070 依 ID 補入
      forkJoin([
        this.service.queryASS13050(body),
        this.service.queryASS13070(body as ASS13070QueryRequest),
      ]).pipe(
        this.withLoading(() => this.tableLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe(([res, res70]) => {
        if (res.Status !== '0000') return;
        const extra = new Map((res70.Data ?? []).map(r => [r.ID, r]));
        const assetSet = new Set(assetIds);
        const rows = (res.Data ?? []).map(r => {
          const e = extra.get(r.ID);
          return { ...r, DEPRE_YN_NAME: e?.DEPRE_YN_NAME, SUBPOENA_ID: e?.SUBPOENA_ID, GET_DATE: e?.GET_DATE };
        }).filter(r =>
          !ASS13070_EXCLUDED_ASSET_STATUS.includes(r.ASSET_STATUS ?? '') &&
          (assetSet.size === 0 || assetSet.has(r.ASSET_ID ?? '')),
        );
        this.tableData.set(rows);
        this.totalRecords.set(rows.length);
        this.selectedItems = [];
      });
    });
  }

  /** 進入移轉頁（需先查詢並勾選至少一筆） */
  public onGoTransfer(): void {
    if (this.tableData().length === 0) {
      this.messageService.warnBubble('請先查詢並勾選資料');
      return;
    }
    if (this.selectedItems.length === 0) {
      this.messageService.warnBubble('請至少勾選一筆資料');
      return;
    }
    if (this.selectedItems.some(r => r.ID == null)) {
      this.messageService.warnBubble('勾選資料缺少主鍵 ID，無法移轉');
      return;
    }
    this.onCreate(this.selectedItems);
  }
}
