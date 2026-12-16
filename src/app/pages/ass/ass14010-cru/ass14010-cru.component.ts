import { NgIf } from '@angular/common';
import { Component, OnInit, } from '@angular/core';
import { FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { untilDestroyed } from '@ngneat/until-destroy';
import { TranslateModule } from '@ngx-translate/core';
import { ass14010detailData, Ass14010InvoicePayload, Ass14010Items, Ass14010SavePayload, Ass14010Service, Ass14010Supplier } from '@service/api/ass/ass14010.service';
import { DropdownApiService } from '@service/utility/dropdown-api.service';
import { DropDownListService } from '@service/utility/dropDownList.service';
import { BasicCruPageComponent } from '@shared/componentextends/basic-crupage/basic-cru-page.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { CalendarComponent } from '@shared/components/calendar/calendar.component';
import { DropdownComponent } from '@shared/components/dropdown/dropdown.component';
import { InputNumberComponent } from '@shared/components/input-number/input-number.component';
import { InputTextComponent } from '@shared/components/input-text/input-text.component';
import { MenubarComponent } from '@shared/components/menubar/menubar.component';
import { MultiSelectComponent } from '@shared/components/multi-select/multi-select.component';
import { TableEditComponent } from '@shared/components/table-edit/table-edit.component';
import { EditColumn } from '@shared/components/table-edit/table-edit.model';
import { CRUDStatus } from '@shared/models/system/CRUDstatus';
import { PanelModule } from 'primeng/panel';
import { forkJoin } from 'rxjs';

//3.1.4.1  進貨發票建檔作業 CRU
@Component({
  selector: 'app-ass14010-cru',
  templateUrl: './ass14010-cru.component.html',
  standalone: true,
  imports: [
    MenubarComponent,
    MultiSelectComponent,
    ButtonComponent,
    PanelModule,
    FormsModule,
    ReactiveFormsModule,
    InputTextComponent,
    InputNumberComponent,
    DropdownComponent,
    CalendarComponent,
    NgIf,
    TableEditComponent,
    TranslateModule]

})
export class ASS14010CRUComponent extends BasicCruPageComponent<ass14010detailData> implements OnInit {
  // ----------------------------------------------------------------
  dataForm = this.formBuilder.nonNullable.group({
    // 明細由 STO_NO、RECEIPT_NO進行查詢
    MID: [this.authService.getUserInfo()?.mid || null], //token取
    STO_NO: [this.authService.getUserInfo()?.SYS_StoreNo || null], //token取

    // ---查詢頁回報---
    RECEIPT_NO: [''], // 發票/收據號碼
    TOKEN_NO: [{ value: '', disabled: true }], // 驗收單號
    RECEIPT_INS_ID: [null], // 發票維護單號
    SUPPLIER_ID: [null], // 供應商代碼
    RECEIPT_TYPE: [null], // 單據代碼
    INV_FORMAT: [null], // 發票格式
    TAX_CODE: ['1'], // 稅別
    NTX_AMT: [{ value: null as number | null, disabled: true }], // 未稅金額
    TX_AMT: [{ value: null as number | null, disabled: true }], // 稅額
    AMT: [{ value: null as number | null, disabled: true }], // 含稅金額
    REDU_CODE: ['1'], // 扣抵別
    RECEIPT_STATUS: ['1'], //(1.可刪除 2.不可刪除)
    //------

    TICKET_BE: [{ value: 0 as number | null, disabled: true }], // 付款天數(=廠商月結天數，選供應商自動帶入，僅顯示；送出用 getRawValue 取值)
    RECEIPT_DATE: [null], // 發票日期
    TICKET_DATE: [null], // 付款日期
    DEC_YM: [null], // 申報年月(YYYYMM)
  });
  //---------下拉選單-------------------------------------------------------
  SUPPLIER_ID_Options: { value: string; label: string }[] = []; // 供應商編號 下拉選項 (ass12050: queryPOS2013_DropDownList)
  private supplierPayDays = new Map<string, number>(); // 供應商編號 -> 月結(付款條件)天數
  RECEIPT_TYPE_Options: { value: string; label: string }[] = [ // 單據種類 下拉選項
    { value: "0", label: '發票' },
    { value: "1", label: '收據' },
  ];
  TOKEN_NO_Options:
    { SUBCHECK_ID: string; TAX_AMT: number; NTAX_AMT: number; AMT: number }[] = []; // 驗收單號 下拉選項 (ass15070: queryFAASSCHKMASS15070_DropDownList)
  INV_FORMAT_Options: { value: string; label: string }[] = []; // 發票格式 下拉選項 (fin15030: queryTDS1007_DropDownList)
  TAX_CODE_Options: { value: string; label: string }[] = [
    { value: "1", label: '應稅' },
    { value: "3", label: '免稅' },
  ];
  REDU_CODE_Options: { value: string; label: string }[] = []; // 扣抵別 下拉選項 (querySys1000({ SYS_Type: 'PUR_DiscNo' }))
  // ---------供應商 表格-------------------------------------------------------
  orgsupplierData: Ass14010Supplier[] = []; // 原始供應商備份
  private orgTicketBe: number | null = 0; // 原始付款天數備份
  supplierData: Ass14010Supplier[] = [];
  supplierColumn: EditColumn[] = []; //等下拉讀取完成後寫入定義
  defaultsupplier = {
    'RECEIPT_TYPE': null, // 單據種類(0發票 1收據)
    'RECEIPT_NO': null, // 發票號碼
    'RECEIPT_DATE': null, // 發票日期
    'TICKET_DATE': null, // 付款日期
    'DEC_YM': this.calcDecYm(new Date()), // 申報年月 = 新增當下日期所屬期別（雙數月）
    'INV_FORMAT': null, // 發票格式
    'TAX_CODE': null, // 稅別(選單據種類後自動帶入)
    'REDU_CODE': null, // 扣抵別(選單據種類後自動帶入)

    'TOTAL_AMT': null, // 發票總金額
    'TOTAL_NTX_AMT': null, // 未稅總金額
    'TOTAL_TX_AMT': null, // 稅額總金額
  };
  // ---------單據明細 表格-------------------------------------------------------
  orgitemData: Ass14010Items[] = []; // 原始供應商備份
  itemData: Ass14010Items[] = [];
  itemColumn: EditColumn[] = [];
  // ----------------------------------------------------------------
  constructor(
    private ass14010Service: Ass14010Service,
    private readonly dropDownListService: DropDownListService,
    private readonly dropdownApiService: DropdownApiService,
  ) {
    super(); // 呼叫父類建構子
  }

  ngOnInit(): void {
    this.initializePage('ASS14010', this.dataForm);

    // 一張維護單可含多張發票，明細改用 RECEIPT_INS_ID 查（列表的 RECEIPT_NO 已是逗號串接）
    const { STO_NO, RECEIPT_INS_ID } = this.dataForm.getRawValue();

    this.get14010Detail(STO_NO, RECEIPT_INS_ID);

    this.loadOptions();
    //編輯/查看 進來就先取得一次驗收單選項
    const supplierId = this.dataForm.get('SUPPLIER_ID')?.value;
    if (supplierId && this.crudstatus != CRUDStatus.Create) {
      this.loadTokenOptions(supplierId);
    }

    // 監聽供應商變更
    this.dataForm.controls.SUPPLIER_ID.valueChanges
      .pipe(untilDestroyed(this))
      .subscribe(supplierId => {

        // 更換供應商時，原本選擇的驗收單全部清除
        this.itemData = [];

        // 付款天數 = 廠商月結天數；寫入後由下方 TICKET_BE 監聽重算付款日期
        const payDays = supplierId ? this.supplierPayDays.get(supplierId) ?? null : null;
        this.dataForm.controls.TICKET_BE.setValue(payDays);
        if (supplierId && payDays === null) {
          this.messageService.warnBubble('此供應商未設定月結天數，請至廠商主檔設定，或手動輸入付款日期。');
        }

        this.dataForm.patchValue({
          TOKEN_NO: '',
          NTX_AMT: 0,
          TX_AMT: 0,
          AMT: 0
        });

        // 根據供應商重新取得驗收單
        this.loadTokenOptions(supplierId);
      });

    // 監聽付款天數變更（含選供應商自動帶入、手動修改）→ 重算每筆發票的付款日期
    this.dataForm.controls.TICKET_BE.valueChanges
      .pipe(untilDestroyed(this))
      .subscribe(() => {
        this.supplierData = this.supplierData.map(item => {
          const ticketDate = this.calcTicketDate(item.RECEIPT_DATE);
          return { ...item, TICKET_DATE: ticketDate };
        });
      });
  }

  onSubmit(frm: FormGroup) {// 驗證單據明細
    // --------------------------
    //必須至少有一筆供應商資料
    if (this.supplierData.length < 1) {
      this.messageService.errorBubble('發票資料不可為空。');
      return;
    }
    for (let i = 0; i < this.supplierData.length; i++) {
      const row = this.supplierData[i];
      const result = this.validateSupplierRow(row);
      if (!result.isValid) {
        this.messageService.unblockUi();
        this.messageService.errorBubble(`發票資料 第 ${i + 1} 筆錯誤: ${result.errorMessage}`);
        return;
      }
    }
    for (let i = 0; i < this.itemData.length; i++) {
      const row = this.itemData[i];
      const result = this.validateItemRow(row);
      if (!result.isValid) {
        this.messageService.unblockUi();
        this.messageService.errorBubble(`單據資料 第 ${i + 1} 筆錯誤: ${result.errorMessage}`);
        return;
      }
    }
    // 跨列檢查：發票號碼不可重複、發票金額合計須等於單據金額合計
    const crossCheck = this.validateInvoicesAgainstItems();
    if (!crossCheck.isValid) {
      this.messageService.unblockUi();
      this.messageService.errorBubble(crossCheck.errorMessage);
      return;
    }
    this.handleSubmit(frm, () => {
      switch (this.crudstatus) {
        case CRUDStatus.Create:
          if (this.canAdd()) {
            const payload: Ass14010SavePayload = {
              MID: this.authService.getUserInfo()?.mid || null,
              STO_NO: this.authService.getUserInfo()?.SYS_StoreNo || null,
              ...this.buildSavePayload(),
            };
            this.ass14010Service.insertASS14010(payload).subscribe(() => {
              this.messageService.successBubble('新增成功');
              this.onCancel(); // 導回查詢頁(與修改成功一致)
            });
            this.loading = false;
          }
          break;

        case CRUDStatus.Edit:
          if (this.canEdit()) {
            const payload: Ass14010SavePayload = {
              RECEIPT_INS_ID: frm.get('RECEIPT_INS_ID')?.value,
              ...this.buildSavePayload(),
            };
            this.ass14010Service.updateASS14010(payload).subscribe((res) => {
              if (res.Data.O_MSGTYPE === 'S') {
                this.messageService.successBubble('更新成功');
                this.onCancel();
              } else {
                this.messageService.errorBubble('更新失敗: ' + (res.Data.O_MESSAGE || '更新失敗'));
              }
            });
            this.loading = false;
          }
          break;
      }
    });
  }
  //讀取明細
  get14010Detail(STO_NO: string | null, RECEIPT_INS_ID: string | null) {
    if (this.crudstatus == CRUDStatus.Edit || this.crudstatus == CRUDStatus.Read) {
      if (this.crudstatus == CRUDStatus.Edit) {
        this.dataForm.controls.SUPPLIER_ID.disable();
      }
      if (!STO_NO || !RECEIPT_INS_ID) {
        this.messageService.errorBubble('明細必須包含分店編號與發票維護單號');
        return;
      }
      this.ass14010Service
        .queryDetailASS14010({ STO_NO, RECEIPT_INS_ID })
        .pipe(untilDestroyed(this))
        .subscribe(res => {
          if (res.Data) {
            // 發票改從 Invoices 讀；ID 要保留，更新時原樣帶回（null 會被後端當新增並刪掉原本那筆）
            const invoices = res.Data.Invoices ?? [];
            this.supplierData = invoices.map(inv => ({
              ID: inv.ID,
              RECEIPT_TYPE: inv.RECEIPT_TYPE,
              RECEIPT_NO: inv.RECEIPT_NO,
              RECEIPT_DATE: new Date(inv.RECEIPT_DATE),
              TICKET_DATE: inv.TICKET_DATE ? new Date(inv.TICKET_DATE) : null,
              DEC_YM: this.parseDecYm(inv.DEC_YM),
              INV_FORMAT: inv.INV_FORMAT ?? '',
              TAX_CODE: inv.TAX_CODE ?? '',
              TAX_CODE_NAME: inv.TAX_CODE_NAME,
              REDU_CODE: inv.REDU_CODE ?? '',
              REDU_CODE_NAME: inv.REDU_CODE_NAME,
              TOTAL_NTX_AMT: inv.NTX_AMT,
              TOTAL_TX_AMT: inv.TX_AMT,
              TOTAL_AMT: inv.AMT,
            }));
            const detailsRaw = res.Data.Details;
            this.itemData = Array.isArray(detailsRaw) ? [...detailsRaw] : (detailsRaw ? [detailsRaw] : []);

            // 付款天數在 Supplier(主檔)
            const ticketBe = res.Data.Supplier?.TICKET_BE ?? 0;
            this.dataForm.controls.TICKET_BE.setValue(ticketBe, { emitEvent: false }); // 不觸發重算，保留 DB 既有付款日期

            this.syncDefaultDecYm(); // 修改模式新增列：申報年月比照第一筆
            this.orgsupplierData = JSON.parse(JSON.stringify(this.supplierData));
            this.orgitemData = JSON.parse(JSON.stringify(this.itemData));
            this.orgTicketBe = ticketBe;
          } else {
            this.supplierData = [];
            this.itemData = [];
          }
        });
    }
  }

  // 讀取 dropdown 選項
  loadOptions() {
    const supplier$ = this.dropDownListService.queryPOS2013_DropDownList({});
    const invFormat$ = this.dropDownListService.queryTDS1007_DropDownList({ mid: 0 });
    const reduCode$ = this.dropdownApiService.querySys1000({ SYS_Type: 'PUR_DiscNo' });

    forkJoin([supplier$, invFormat$, reduCode$])
      .pipe(untilDestroyed(this))
      .subscribe(([resSup, resInv, resRedu]) => {

        // 1. 供應商
        this.SUPPLIER_ID_Options = (resSup.Data ?? []).map(item => ({
          value: item.VEN_No ?? item.No ?? '',
          label: `${item.VEN_No ?? item.No ?? ''} - ${item.Name ?? ''}`,
        }));
        this.supplierPayDays = new Map(
          (resSup.Data ?? [])
            .filter(item => item.VEN_PayConditionDay != null)
            .map(item => [item.VEN_No ?? item.No ?? '', Number(item.VEN_PayConditionDay)] as [string, number])
        );

        // 2. 發票格式
        this.INV_FORMAT_Options = (resInv.Data.INV_GUITypes ?? [])
          .filter(item => ['21', '22', '25'].includes(item.INV_GUIType))
          .sort((a, b) => a.INV_GUIType.localeCompare(b.INV_GUIType))
          .map(item => ({
            label: `${item.INV_GUIType}-${item.INV_GUIName}`,
            value: item.INV_GUIType
          }));

        // 3. 扣抵別
        this.REDU_CODE_Options = (resRedu ?? []).map(res => ({
          label: res.No + '-' + res.Name,
          value: res.No,
        }));

        // 尚未選供應商，不載入驗收單
        // this.TOKEN_NO_Options = [];

        this.initSupplierColumns();
      });
  }
  private loadTokenOptions(supplierId: string | null) {

    // 尚未選擇供應商
    if (!supplierId) {
      this.TOKEN_NO_Options = [];

      // 清空已選的單據資料
      this.itemData = [];

      this.dataForm.patchValue({
        TOKEN_NO: '',
        NTX_AMT: 0,
        TX_AMT: 0,
        AMT: 0
      });

      // 重新建立欄位，讓驗收單 dropdown Disabled
      this.initSupplierColumns();

      return;
    }

    this.ass14010Service
      .queryFAASSCHKD_LIST_DropDownList({
        SUPPLIER_ID: supplierId
      })
      .pipe(untilDestroyed(this))
      .subscribe(res => {

        this.TOKEN_NO_Options = (res.Data ?? []).map((item: any) => ({
          SUBCHECK_ID: item.SUBCHECK_ID,
          TAX_AMT: item.TAX_AMT,
          NTAX_AMT: item.NTAX_AMT,
          AMT: item.AMT
        }));

        // 當該供應商查無驗收單時跳出提醒 (新增才檢查)
        if (this.crudstatus == CRUDStatus.Create) {
          const supplierID = this.dataForm.get('SUPPLIER_ID')?.value
          if (supplierID && this.TOKEN_NO_Options.length === 0) { // 供應商有值但是找不到任何單據資料
            this.messageService.warnBubble('該供應商沒有相關驗收單！');
          }
        }

        // 重新建立欄位，更新 dropdown options
        this.initSupplierColumns();
      });
  }
  //---發票明細---
  /** 將 Date 物件轉為 YYYYMM 字串，若原本就是字串則直接回傳 */
  private formatToDecYm(value: Date | string | null | undefined): string | null {
    if (!value) return null;
    if (typeof value === 'string') return value;
    if (value instanceof Date) {
      const year = value.getFullYear();
      const month = (value.getMonth() + 1).toString().padStart(2, '0');
      return `${year}${month}`;
    }
    return null;
  }
  /** 將 YYYYMM 字串(或既有 Date/ISO 字串)轉為 Date 物件，供月份選擇器顯示 */
  private parseDecYm(value: string | Date | null | undefined): Date | null {
    if (!value) return null;
    if (value instanceof Date) return value;
    if (/^\d{6}$/.test(value)) {
      return new Date(+value.substring(0, 4), +value.substring(4, 6) - 1, 1);
    }
    const date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }
  /**
   * 付款日期：以發票當月月底為基準，每 30 天加一個月（落在該月月底），餘數天再往後加
   * 例：發票 2026/12/10
   *   0 天  → 當月月底 2026/12/31
   *   30 天 → 隔月月底 2027/01/31
   *   45 天 → 隔月月底 + 15 天 = 2027/02/15
   * 尚無發票日期或付款天數時回傳 null
   */
  private calcTicketDate(receiptDate: Date | string | null | undefined): Date | null {
    if (!receiptDate) return null;
    const date = new Date(receiptDate);
    if (isNaN(date.getTime())) return null;

    const payDays = this.dataForm.controls.TICKET_BE.value;
    if (payDays === null || payDays === undefined || isNaN(Number(payDays))) return null;

    const days = Math.max(0, Math.floor(Number(payDays)));
    const months = Math.floor(days / 30);
    const remain = days % 30;
    // day 傳 0 = 前一個月最後一天；remain > 0 即月底再往後加 remain 天
    return new Date(date.getFullYear(), date.getMonth() + months + 1, remain);
  }

  /** Date 轉 yyyy-MM-dd（用本地時區，避免 JSON 序列化成 UTC 少一天） */
  private formatToDateString(value: Date | string | null | undefined): string | null {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) return typeof value === 'string' ? value : null;
    const y = date.getFullYear();
    const m = (date.getMonth() + 1).toString().padStart(2, '0');
    const d = date.getDate().toString().padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /** 組出新增/修改共用的 payload（主檔 + Invoices 陣列） */
  private buildSavePayload(): Omit<Ass14010SavePayload, 'RECEIPT_INS_ID' | 'MID' | 'STO_NO'> {
    const raw = this.dataForm.getRawValue();
    const invoices: Ass14010InvoicePayload[] = this.supplierData.map(row => ({
      ID: row.ID ?? null, // 編輯時原樣帶回；新增列為 null
      RECEIPT_TYPE: row.RECEIPT_TYPE ?? null,
      RECEIPT_NO: row.RECEIPT_NO?.trim() || null,
      RECEIPT_DATE: this.formatToDateString(row.RECEIPT_DATE),
      TICKET_DATE: this.formatToDateString(row.TICKET_DATE),
      DEC_YM: this.formatToDecYm(row.DEC_YM), // Date -> YYYYMM 字串
      INV_FORMAT: row.INV_FORMAT ?? null,
      TAX_CODE: row.TAX_CODE ?? null,
      REDU_CODE: row.REDU_CODE ?? null,
      NTX_AMT: Number(row.TOTAL_NTX_AMT) || 0,
      TX_AMT: Number(row.TOTAL_TX_AMT) || 0,
      AMT: Number(row.TOTAL_AMT) || 0,
    }));
    return {
      SUPPLIER_ID: raw.SUPPLIER_ID,
      TICKET_BE: raw.TICKET_BE ?? null,
      TOKEN_NO: raw.TOKEN_NO ?? '',
      Invoices: invoices,
    };
  }

  /** 單據明細金額合計 */
  private getItemTotals(): { ntx: number; tx: number; amt: number } {
    return this.itemData.reduce(
      (acc, item) => ({
        ntx: acc.ntx + (Number(item.NTX_AMT) || 0),
        tx: acc.tx + (Number(item.TX_AMT) || 0),
        amt: acc.amt + (Number(item.AMT) || 0),
      }),
      { ntx: 0, tx: 0, amt: 0 }
    );
  }

  /**
   * 只有 1 筆發票時，把單據合計帶入該筆發票作為預設值
   * 尚未選單據種類(例如 table-edit 自動新增的列)不帶入，選了發票/收據後才帶
   * @param onlyIfEmpty true：三個金額都還沒填才帶入（發票表格編輯時用，避免蓋掉手動輸入）
   */
  private syncSingleInvoiceAmount(onlyIfEmpty = false) {
    if (this.supplierData.length !== 1) return;
    const row = this.supplierData[0];
    if (!row.RECEIPT_TYPE) return;
    const isEmpty = (v: number | null | undefined) => v === null || v === undefined;
    if (onlyIfEmpty && !(isEmpty(row.TOTAL_NTX_AMT) && isEmpty(row.TOTAL_TX_AMT) && isEmpty(row.TOTAL_AMT))) return;
    const totals = this.getItemTotals();
    const isReceipt = row.RECEIPT_TYPE === '1'; // 收據：稅額 = 0，含稅 = 未稅 + 稅額 = 未稅
    this.supplierData = [{
      ...this.supplierData[0],
      TOTAL_NTX_AMT: totals.ntx,
      TOTAL_TX_AMT: isReceipt ? 0 : totals.tx,
      TOTAL_AMT: isReceipt ? totals.ntx : totals.amt,
    }];
  }

  /**
   * 跨列驗證：發票號碼不可重複、發票金額合計須等於單據金額合計
   * 收據的稅額固定為 0，稅額/含稅會跟驗收單對不上，所以有收據時只比對未稅金額；全部都是發票才比對三項
   */
  private validateInvoicesAgainstItems(): { isValid: boolean; errorMessage: string } {
    // 同一張單內「單據種類 + 號碼」不可重複
    const keys = this.supplierData
      .filter(r => !!r.RECEIPT_NO?.trim())
      .map(r => `${r.RECEIPT_TYPE}|${r.RECEIPT_NO.trim()}`);
    const duplicated = keys.find((key, idx) => keys.indexOf(key) !== idx);
    if (duplicated) {
      return { isValid: false, errorMessage: `發票/收據號碼 ${duplicated.split('|')[1]} 重複。` };
    }

    const items = this.getItemTotals();
    const invoices = this.supplierData.reduce(
      (acc, r) => ({
        ntx: acc.ntx + (Number(r.TOTAL_NTX_AMT) || 0),
        tx: acc.tx + (Number(r.TOTAL_TX_AMT) || 0),
        amt: acc.amt + (Number(r.TOTAL_AMT) || 0),
      }),
      { ntx: 0, tx: 0, amt: 0 }
    );
    const hasReceipt = this.supplierData.some(r => r.RECEIPT_TYPE === '1');
    const isMismatch = hasReceipt
      ? invoices.ntx !== items.ntx
      : invoices.ntx !== items.ntx || invoices.tx !== items.tx || invoices.amt !== items.amt;
    if (isMismatch) {
      return {
        isValid: false,
        errorMessage: `發票金額合計(未稅 ${invoices.ntx} / 稅額 ${invoices.tx} / 含稅 ${invoices.amt}) `
          + `與單據金額合計(未稅 ${items.ntx} / 稅額 ${items.tx} / 含稅 ${items.amt}) 不一致。`,
      };
    }
    return { isValid: true, errorMessage: '' };
  }

  /** 新增列的申報年月預設值：修改模式比照第一筆（第一筆未填則用當下期別），新增模式用當下日期期別 */
  private getDefaultDecYm(): Date | null {
    const first = this.crudstatus === CRUDStatus.Edit ? this.supplierData[0]?.DEC_YM : null;
    return first instanceof Date && !isNaN(first.getTime()) ? new Date(first) : this.calcDecYm(new Date());
  }

  /** 將申報年月預設值同步到 defaultsupplier（值有變才換參考，避免 table-edit 反覆觸發 ngOnChanges） */
  private syncDefaultDecYm(): void {
    if (this.crudstatus !== CRUDStatus.Edit) return;
    const next = this.getDefaultDecYm();
    const cur = this.defaultsupplier.DEC_YM;
    if (cur?.getTime() === next?.getTime()) return;
    this.defaultsupplier = { ...this.defaultsupplier, DEC_YM: next };
  }

  /** 申報年月 = 指定日期所屬期別，單數月進位到下一個雙數月（1→2、3→4…11→12），雙數月不變 */
  private calcDecYm(baseDate: Date | string | null | undefined): Date | null {
    if (!baseDate) return null;
    const date = new Date(baseDate);
    if (isNaN(date.getTime())) return null;
    const month = date.getMonth() + 1;
    const evenMonth = month % 2 === 0 ? month : month + 1; // 最大 11→12，不會跨年
    return new Date(date.getFullYear(), evenMonth - 1, 1);
  }

  /** 發票營業稅率 5% */
  private static readonly INVOICE_TAX_RATE = 0.05;

  /** 發票稅額 = 未稅 × 5%（四捨五入到整數），含稅 = 未稅 + 稅額 */
  private calcInvoiceTax(ntxAmt: number | null | undefined): Pick<Ass14010Supplier, 'TOTAL_TX_AMT' | 'TOTAL_AMT'> {
    const ntx = Number(ntxAmt) || 0;
    const tx = Math.round(ntx * ASS14010CRUComponent.INVOICE_TAX_RATE);
    return { TOTAL_TX_AMT: tx, TOTAL_AMT: ntx + tx };
  }

  /** 收據稅額 = 0，含稅 = 未稅 + 稅額 = 未稅 */
  private calcReceiptAmount(ntxAmt: number | null | undefined): Pick<Ass14010Supplier, 'TOTAL_TX_AMT' | 'TOTAL_AMT'> {
    const ntx = Number(ntxAmt) || 0;
    return { TOTAL_TX_AMT: 0, TOTAL_AMT: ntx };
  }

  private toEvenMonth = (_rowData: Ass14010Supplier, value: Date | null): Record<string, unknown> => {
    if (!(value instanceof Date) || isNaN(value.getTime())) return {};
    const month = value.getMonth() + 1;
    return month % 2 === 0 ? {} : { DEC_YM: new Date(value.getFullYear(), month, 1) };
  };
  //欄位名稱初始化
  private initSupplierColumns() {
    this.supplierColumn = [
      // 選單據種類後才自動帶入對應資訊（未選則不帶，例如 table-edit 自動新增的列）：
      //   收據 → 發票格式 22、稅別 3-免稅、扣抵別 3-代表進項不可扣抵之進貨及費用
      //   發票 → 發票格式 21、稅別 1-應稅、扣抵別 1-代表進項可扣抵之進貨及費用；已有未稅金額時稅額 = 未稅 × 5%
      // 帶入後仍可手動調整
      {
        field: 'RECEIPT_TYPE', header: '單據種類', type: 'dropdown', options: [...this.RECEIPT_TYPE_Options], optionLabel: 'label', optionValue: 'value',
        calculate: (row: Ass14010Supplier, value: string | null) => {
          if (value === '1') {
            const hasNtx = row.TOTAL_NTX_AMT !== null && row.TOTAL_NTX_AMT !== undefined;
            return { INV_FORMAT: '22', TAX_CODE: '3', REDU_CODE: '3', ...(hasNtx ? this.calcReceiptAmount(row.TOTAL_NTX_AMT) : {}) };
          }
          if (value === '0') {
            const hasNtx = row.TOTAL_NTX_AMT !== null && row.TOTAL_NTX_AMT !== undefined;
            return { INV_FORMAT: '21', TAX_CODE: '1', REDU_CODE: '1', ...(hasNtx ? this.calcInvoiceTax(row.TOTAL_NTX_AMT) : {}) };
          }
          return {};
        }
      },
      { field: 'RECEIPT_NO', header: '發票/收據號碼', type: 'input' },
      // 發票日期變更 -> 自動帶入付款日期（見 calcTicketDate）；申報年月未填時補當下日期期別
      {
        field: 'RECEIPT_DATE', header: '發票日期', type: 'date', calculate: (row: Ass14010Supplier, value: Date | null) => {
          const d = this.calcTicketDate(value);
          return {
            ...(d ? { TICKET_DATE: d } : {}),
            ...(row.DEC_YM ? {} : { DEC_YM: this.getDefaultDecYm() }),
          };
        }
      },
      { field: 'TICKET_DATE', header: '付款日期', type: 'date' },
      // --- 申報年月：月份選擇器只顯示雙數月（#1324）；手動輸入單數月仍由 calculate 自動進位（比照 FIN72010 #1042）、存檔另有驗證 ---
      { field: 'DEC_YM', header: '申報年月', type: 'date', width: '120px', dateFormat: 'yy-mm', view: 'month', evenMonthOnly: true, calculate: this.toEvenMonth },
      { field: 'INV_FORMAT', header: '發票格式', type: 'dropdown', options: [...this.INV_FORMAT_Options], optionLabel: 'label', optionValue: 'value' },
      { field: 'TAX_CODE', header: '稅別', type: 'dropdown', options: [...this.TAX_CODE_Options], optionLabel: 'label', optionValue: 'value' },
      { field: 'REDU_CODE', header: '扣抵別', type: 'dropdown', options: [...this.REDU_CODE_Options], optionLabel: 'label', optionValue: 'value' },

      // 金額：只有 1 筆發票時，選驗收單會以單據合計作為預設值帶入
      // 發票：改未稅/稅額時含稅金額自動 = 未稅 + 稅額，皆可手動調整(存檔時驗證三者一致)
      // 收據：稅額固定 0 且不可編輯，含稅金額 = 未稅 + 稅額
      {
        field: 'TOTAL_NTX_AMT', header: '未稅金額', type: 'inputNumber', aggregate: 'sum',
        // 收據：稅額 0、含稅 = 未稅；發票(應稅)：稅額預設 = 未稅 × 5%；其他(未選/免稅發票)：只重算含稅金額
        calculate: (row: Ass14010Supplier, value: number | null) => {
          if (row.RECEIPT_TYPE === '1') return this.calcReceiptAmount(value);
          if (row.RECEIPT_TYPE === '0' && row.TAX_CODE !== '3') return this.calcInvoiceTax(value);
          return { TOTAL_AMT: (Number(value) || 0) + (Number(row.TOTAL_TX_AMT) || 0) };
        }
      },
      {
        field: 'TOTAL_TX_AMT', header: '稅額', type: 'inputNumber', aggregate: 'sum',
        disabled: (_value: unknown, _index?: number, row?: Ass14010Supplier) => row?.RECEIPT_TYPE === '1',
        calculate: (row: Ass14010Supplier, value: number | null) => ({ TOTAL_AMT: (Number(row.TOTAL_NTX_AMT) || 0) + (Number(value) || 0) })
      },
      { field: 'TOTAL_AMT', header: '含稅金額', type: 'inputNumber', aggregate: 'sum' },
    ];
    this.itemColumn = [
      { field: 'TOKEN_NO', header: '驗收單號', type: 'dropdown', options: this.TOKEN_NO_Options, optionLabel: 'SUBCHECK_ID', optionValue: 'SUBCHECK_ID', disabled: () => !this.dataForm.getRawValue().SUPPLIER_ID },
      // { field: 'TOKEN_NO', header: '驗收單號', type: 'input' },
      { field: 'NTX_AMT', header: '未稅金額', type: 'inputNumber', aggregate: 'sum', disabled: () => true },
      { field: 'TX_AMT', header: '稅額', type: 'inputNumber', aggregate: 'sum', disabled: () => true },
      { field: 'AMT', header: '含稅金額', type: 'inputNumber', aggregate: 'sum', disabled: () => true },
    ];
  }
  // 依據明細驗收單號進行主檔 token_no 刷新
  onSupplierDataChange(eventData: Ass14010Supplier[]) {
    // 2. 實作「發票號清空連帶清除單據資料」
    // 檢查是否還有任何發票號碼存在
    // const hasReceiptNo = this.supplierData.some(item => item.RECEIPT_NO && item.RECEIPT_NO.trim() !== '');

    // // 如果發票號碼被清空（例如使用者刪除文字或整列），則清空單據資料
    // if (!hasReceiptNo) {
    //   this.itemData = []; // 清空單據明細表格
    //   // 同步更新主表單中的驗收單號與金額欄位
    //   this.dataForm.patchValue({ TOKEN_NO: '', NTX_AMT: 0, TX_AMT: 0, AMT: 0, TICKET_BE: 0 });
    // }

    // 1. 變更後的資料同步回 supplierData
    this.supplierData = eventData;
    this.syncDefaultDecYm(); // 第一筆申報年月變更時，新增列預設值跟著變

    // 2. 只有當整筆發票列都被刪除（supplierData 為空）時才清空單據資料
    // 避免使用者還沒填發票號碼、但先切換單據種類時誤將驗收單清空
    if (!this.supplierData || this.supplierData.length === 0) {
      this.itemData = [];

      this.dataForm.patchValue({
        TOKEN_NO: '',
        NTX_AMT: 0,
        TX_AMT: 0,
        AMT: 0,
      });
    }

    // 3. 只剩 1 筆發票且金額尚未填寫時(例如剛新增列)，以單據合計帶入預設值；已有金額則不覆蓋使用者輸入
    this.syncSingleInvoiceAmount(true);
  }

  //驗證供應商資料
  validateSupplierRow = (rowData: Ass14010Supplier): { isValid: boolean; errorMessage: string } => {
    // 0. 單據種類必填
    if (!rowData?.RECEIPT_TYPE) {
      return { isValid: false, errorMessage: '單據種類不能為空。' };
    }
    // 1. 檢查發票/收據號碼是否為空
    const RECEIPT_NO = rowData?.RECEIPT_NO?.trim();
    if (!RECEIPT_NO) {
      return { isValid: false, errorMessage: '發票/收據號碼不能為空。' };
    }
    // 2. 只有「發票」才檢查格式 (兩碼英文+八碼數字，例如 AB12345678)；收據號碼格式不固定
    const receiptNoPattern = /^[A-Z]{2}\d{8}$/;
    if (rowData.RECEIPT_TYPE === '0' && !receiptNoPattern.test(RECEIPT_NO)) {
      return { isValid: false, errorMessage: '發票號碼格式不正確，應為兩碼英文加八碼數字。' };
    }
    // 申報年月僅限雙數月
    if (rowData.DEC_YM instanceof Date && (rowData.DEC_YM.getMonth() + 1) % 2 !== 0) {
      return { isValid: false, errorMessage: '申報年月僅接受雙數月（02/04/06/08/10/12）。' };
    }
    // 3. 收據稅額須為 0；發票、收據的含稅金額都應為未稅金額加稅額
    if (rowData.RECEIPT_TYPE === '1' && (Number(rowData.TOTAL_TX_AMT) || 0) !== 0) {
      return { isValid: false, errorMessage: '收據的稅額應為 0。' };
    }
    const expectedTotal = (Number(rowData.TOTAL_NTX_AMT) || 0) + (Number(rowData.TOTAL_TX_AMT) || 0);
    if (Number(rowData.TOTAL_AMT) !== expectedTotal) {
      return { isValid: false, errorMessage: `含稅金額應為未稅金額加稅額，應為 (${expectedTotal}) 元。` };
    }

    return { isValid: true, errorMessage: '' };
  }
  // ---驗收單明細---

  //依據明細驗收單號進行主檔token_no刷新
  onItemDataChange(eventData: Ass14010Items[]) {
    // 1. 變更後的資料同步回 itemData
    // 遍歷 eventData，若 TOKEN_NO 有值且金額為空，則從 Options 抓取對應金額
    this.itemData = eventData.map(item => {
      if (item.TOKEN_NO) {
        const matchedOption = this.TOKEN_NO_Options.find(opt => opt.SUBCHECK_ID === item.TOKEN_NO);
        if (matchedOption) {
          return {
            ...item,
            // 只有在金額欄位尚未輸入或需要連動時才自動填入
            NTX_AMT: matchedOption.NTAX_AMT,
            TX_AMT: matchedOption.TAX_AMT,
            AMT: matchedOption.AMT
          };
        }
      }
      return item;
    });

    // 2. 取得所有不為空的 TOKEN_NO 並用逗號結合
    const tokenNos = this.itemData
      .map(item => item.TOKEN_NO)
      .filter(no => no !== null && no !== undefined && no !== '')
      .join(',');

    // 3. 更新主表單的值
    // 由於 TOKEN_NO 是 disabled 狀態，setValue 依然有效
    this.dataForm.get('TOKEN_NO')?.setValue(tokenNos);

    // 計算 itemData 的各項總和
    const totalNtx = this.itemData.reduce((sum, item) => sum + (Number(item.NTX_AMT) || 0), 0);
    const totalTx = this.itemData.reduce((sum, item) => sum + (Number(item.TX_AMT) || 0), 0);
    const totalAmt = this.itemData.reduce((sum, item) => sum + (Number(item.AMT) || 0), 0);

    // 3. 只有 1 筆發票時才自動同步金額；多筆時由使用者自行分配，存檔時再檢查合計
    this.syncSingleInvoiceAmount();

    // 4. 同步更新主表單的金額欄位 (如果 dataForm 也需要顯示)
    this.dataForm.patchValue({
      NTX_AMT: totalNtx,
      TX_AMT: totalTx,
      AMT: totalAmt
    });

  }

  //驗收單號前端驗證機制
  validateItemRow = (rowData: Ass14010Items): { isValid: boolean; errorMessage: string } => {
    const TOKEN_NO = rowData?.TOKEN_NO?.trim();

    // 1. 檢查驗收單號是否為空
    if (!TOKEN_NO) {
      return { isValid: false, errorMessage: '驗收單號不能為空。' };
    }

    // 2. 檢查重複 
    const isDuplicate = this.itemData.some(item =>
      item !== rowData && // 排除掉自己 (記憶體位址比對)
      item.TOKEN_NO?.trim() === TOKEN_NO
    );

    if (isDuplicate) {
      return { isValid: false, errorMessage: `驗收單號不可重複。` };
    }

    return { isValid: true, errorMessage: '' };
  };

  //清除明細內容
  clearSubForm() {
    const restoredData = JSON.parse(JSON.stringify(this.orgsupplierData));

    this.supplierData = restoredData.map((item: any) => ({
      ...item,
      // 手動將字串轉回 Date 物件
      RECEIPT_DATE: item.RECEIPT_DATE ? new Date(item.RECEIPT_DATE) : null,
      TICKET_DATE: item.TICKET_DATE ? new Date(item.TICKET_DATE) : null,
      DEC_YM: this.parseDecYm(item.DEC_YM)
    }));
    this.syncDefaultDecYm();
    this.itemData = JSON.parse(JSON.stringify(this.orgitemData));
    this.dataForm.controls.TICKET_BE.setValue(this.orgTicketBe, { emitEvent: false }); // 還原付款天數(不重算付款日期)
  }
}
