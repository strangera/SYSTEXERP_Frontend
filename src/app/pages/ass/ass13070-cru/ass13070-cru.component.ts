import { AsyncPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal, ViewEncapsulation } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { ASS13070Service } from '@service/api/ass/ass13070.service';
import { Option, TblUserOrgidItem } from '@service/utility/dropdown-api.model';
import { DropdownApiService } from '@service/utility/dropdown-api.service';
import { BasicCruPageComponent } from '@shared/componentextends/basic-crupage/basic-cru-page.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { CalendarComponent } from '@shared/components/calendar/calendar.component';
import { DropdownComponent } from '@shared/components/dropdown/dropdown.component';
import { MenubarComponent } from '@shared/components/menubar/menubar.component';
import { TableReportComponent } from '@shared/components/table-report/table-report.component';
import { formatAmount, formatDate, ReportColumn } from '@shared/components/table-report/table-report.model';
import { PanelModule } from 'primeng/panel';
import { combineLatest, map, Observable, startWith } from 'rxjs';
import {
  ASS13070HandoverRow,
  ASS13070TransferFormRow,
  ASS13070TransferRequest,
} from '../ass13070/ass13070.model';
import { exportHandoverExcel, HANDOVER_COMPANY, idName, labelToIdName, toChineseDate } from './ass13070-handover-excel';

/** 3.1.3.7 財產保管單位設定／移轉作業（移轉）— 移轉後產生可列印的移轉交接單（移植自 ASS13050） */
@Component({
  selector: 'app-ass13070-cru',
  templateUrl: './ass13070-cru.component.html',
  standalone: true,
  providers: [DatePipe],
  encapsulation: ViewEncapsulation.None,
  styles: [`
    .ass13070-print-area table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .ass13070-print-area th, .ass13070-print-area td { border: 1px solid #000; padding: 4px 6px; text-align: center; vertical-align: middle; }
    .ass13070-print-area th { background: #f3d2e0; font-weight: bold; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .ass13070-print-area td.ass13070-money { text-align: right; }
    .ass13070-print-area td.ass13070-sign-cell { min-width: 90px; }
    @media print {
      @page { size: A4 landscape; margin: 10mm; }
      body * { visibility: hidden !important; }
      .ass13070-print-area, .ass13070-print-area * { visibility: visible !important; }
      .ass13070-print-area { position: absolute; left: 0; top: 0; width: 100%; }
    }
  `],
  imports: [
    AsyncPipe,
    DecimalPipe,
    MenubarComponent,
    FormsModule,
    ReactiveFormsModule,
    TranslateModule,
    PanelModule,
    ButtonComponent,
    DropdownComponent,
    CalendarComponent,
    TableReportComponent,
  ],
})
export class ASS13070CRUComponent extends BasicCruPageComponent<ASS13070HandoverRow[]> implements OnInit {
  private readonly ass13070Service = inject(ASS13070Service);
  private readonly dropdownApi = inject(DropdownApiService);
  private readonly datePipe = inject(DatePipe);
  private readonly destroyRef = inject(DestroyRef);

  public readonly dataForm = this.formBuilder.group({
    NEW_HOLD_ORG_ID: new FormControl<string | null>(null, [Validators.required]),
    NEW_HOLD_EMP_ID: new FormControl<string | null>(null, [Validators.required]),
    NEW_USE_ORG_ID: new FormControl<string | null>(null, [Validators.required]),
    NEW_USE_EMP_ID: new FormControl<string | null>(null),
    TRANSFER_DATE: new FormControl<Date | null>(null, [Validators.required]),
    /** 移轉單標題（移植自 ASS13050：交接 / 移轉） */
    HEADLINE: new FormControl<string>('移轉', { nonNullable: true }),
  });

  /** 由查詢頁勾選帶入（重置時還原） */
  private initialRows: ASS13070HandoverRow[] = [];
  readonly tableRows = signal<ASS13070HandoverRow[]>([]);
  selectedRows: ASS13070HandoverRow[] = [];

  /** 移轉完成後的移轉交接單 */
  readonly transferCompleted = signal<boolean>(false);
  readonly printRows = signal<ASS13070TransferFormRow[]>([]);
  readonly printHeadline = signal<string>('移轉');
  readonly printDate = signal<string>('');

  readonly titleOptions: Option[] = [
    { value: '交接', label: '交接' },
    { value: '移轉', label: '移轉' },
  ];

  readonly orgOptions$ = this.dropdownApi.querySys3100();
  private readonly userOrgidOptions$ = this.dropdownApi.queryTblUserOrgid();
  readonly newHoldEmpOptions$ = this.empOptionsByOrg(this.dataForm.controls.NEW_HOLD_ORG_ID);
  readonly newUseEmpOptions$ = this.empOptionsByOrg(this.dataForm.controls.NEW_USE_ORG_ID);

  /** 最新一次取得的下拉選項，用於列印時把代碼轉成名稱 */
  private orgOptions: Option[] = [];
  private userOptions: Option[] = [];

  readonly columnsPreview: ReportColumn[] = [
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
    { field: 'FIR_GET_COST', header: '原購入金額', format: formatAmount },
    { field: 'ORI_ORG_NAME', header: '原保管單位' },
    { field: 'ORI_EMP_NAME', header: '原保管人' },
    { field: 'ORI_USE_ORG_NAME', header: '原使用單位' },
    { field: 'ORI_USE_EMP_NAME', header: '原使用人' },
  ];

  ngOnInit(): void {
    this.initializePage('ASS13070');
    const rows = Array.isArray(this.rowdata) ? this.rowdata : [];
    if (rows.length === 0) {
      this.messageService.warnBubble('未帶入查詢資料，請由查詢頁勾選後進入');
      this.onCancel();
      return;
    }
    this.initialRows = rows;
    this.tableRows.set([...rows]);
    this.selectedRows = [...rows];

    // 新保管/使用單位變更時清掉對應人員
    this.dataForm.controls.NEW_HOLD_ORG_ID.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.dataForm.controls.NEW_HOLD_EMP_ID.setValue(null));
    this.dataForm.controls.NEW_USE_ORG_ID.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.dataForm.controls.NEW_USE_EMP_ID.setValue(null));

    this.orgOptions$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(o => (this.orgOptions = o ?? []));
    this.userOrgidOptions$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(o => (this.userOptions = o ?? []));
  }

  /** 依單位過濾人員下拉（移植自 ASS13050） */
  private empOptionsByOrg(orgCtrl: FormControl<string | null>): Observable<Option[]> {
    return combineLatest([orgCtrl.valueChanges.pipe(startWith(orgCtrl.value)), this.userOrgidOptions$]).pipe(
      map(([orgId, options]) =>
        !orgId ? [] : (options ?? []).filter(o => (o as unknown as TblUserOrgidItem).Org_ID === orgId),
      ),
    );
  }

  private labelOf(options: Option[], value: string | null): string {
    if (!value) return '';
    return options.find(o => String(o.value) === value)?.label ?? value;
  }

  onConfirm(): void {
    if (this.selectedRows.length === 0) {
      this.messageService.warnBubble('請至少勾選一筆財產資料');
      return;
    }

    this.handleSubmit(this.dataForm, () => {
      const raw = this.dataForm.getRawValue();
      const handleDate = this.datePipe.transform(raw.TRANSFER_DATE, 'yyyy-MM-dd') ?? '';
      const rows = [...this.selectedRows];

      const payload: ASS13070TransferRequest = {
        ID_LIST: rows.map(r => r.ID).filter((id): id is number => id != null),
        NEW_HOLD_ORG_ID: raw.NEW_HOLD_ORG_ID ?? '',
        NEW_HOLD_EMP_ID: raw.NEW_HOLD_EMP_ID ?? '',
        NEW_USE_ORG_ID: raw.NEW_USE_ORG_ID ?? '',
        NEW_USE_EMP_ID: raw.NEW_USE_EMP_ID || null,
        HANDLE_DATE: handleDate,
      };

      this.ass13070Service.transferASS13070(payload).pipe(
        this.withLoading(),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe(res => {
        if (res.Status !== '0000') {
          this.messageService.errorBubble(res.Message ?? '轉移財產失敗');
          return;
        }
        this.messageService.successBubble('轉移財產成功');
        this.buildTransferForm(rows, raw.HEADLINE, handleDate, {
          holdOrg: raw.NEW_HOLD_ORG_ID,
          holdEmp: raw.NEW_HOLD_EMP_ID,
          useOrg: raw.NEW_USE_ORG_ID,
          useEmp: raw.NEW_USE_EMP_ID,
        });
      });
    });
  }

  /** 以移轉前資料（原保管/原使用）+ 本次新值組出移轉交接單 */
  private buildTransferForm(
    rows: ASS13070HandoverRow[],
    headline: string,
    handleDate: string,
    v: { holdOrg: string | null; holdEmp: string | null; useOrg: string | null; useEmp: string | null },
  ): void {
    const holdOrg = this.labelOf(this.orgOptions, v.holdOrg);
    const holdEmp = this.labelOf(this.userOptions, v.holdEmp);
    const useOrg = this.labelOf(this.orgOptions, v.useOrg);
    const useEmp = this.labelOf(this.userOptions, v.useEmp);
    this.printRows.set(rows.map(r => ({
      ...r,
      NEW_HOLD_ORG_LABEL: holdOrg,
      NEW_HOLD_EMP_LABEL: holdEmp,
      NEW_USE_ORG_LABEL: useOrg,
      NEW_USE_EMP_LABEL: useEmp,
    })));
    this.printHeadline.set(headline || '移轉');
    this.printDate.set(handleDate);
    this.transferCompleted.set(true);
    this.dataForm.disable({ emitEvent: false });
    // 完成確認後自動產出移轉交接表
    this.onDownloadHandover();
  }

  /** 下載移轉交接表 Excel（版面同 ASS13050） */
  onDownloadHandover(): void {
    if (this.printRows().length === 0) return;
    exportHandoverExcel(this.printRows(), this.printHeadline(), this.printDate());
  }

  // ===== 預覽/列印用（與 Excel 相同呈現） =====
  readonly company = HANDOVER_COMPANY;
  readonly idName = idName;
  readonly labelToIdName = labelToIdName;
  readonly toChineseDate = toChineseDate;

  onPrint(): void {
    window.print();
  }

  onReset(): void {
    this.submitted = false;
    this.dataForm.reset({
      NEW_HOLD_ORG_ID: null,
      NEW_HOLD_EMP_ID: null,
      NEW_USE_ORG_ID: null,
      NEW_USE_EMP_ID: null,
      TRANSFER_DATE: null,
      HEADLINE: '移轉',
    });
    this.tableRows.set([...this.initialRows]);
    this.selectedRows = [...this.initialRows];
  }
}
