import { NgIf } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, inject, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Tls51070Service } from '@service/api/tls/tls51070.service';
import { IPOS2004DetailData } from '@service/api/tls/tls52010.service';
import { Pos2004SearchKey } from '@service/utility/dropdown-api.model';
import { DropdownApiService } from '@service/utility/dropdown-api.service';
import { ExportLabelService } from '@service/utility/exportLabel.service';
import { MenubarComponent } from '@shared/components/menubar/menubar.component';
import { BasicCruPageComponent } from '@shared/componentextends/basic-crupage/basic-cru-page.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { TableEditComponent } from '@shared/components/table-edit/table-edit.component';
import { EditColumn } from '@shared/components/table-edit/table-edit.model';
import { validateMinNumber, validateNumber, validateRequired } from '@shared/components/table-edit/validate-field.model';
import { TableReportComponent } from '@shared/components/table-report/table-report.component';
import { ReportColumn } from '@shared/components/table-report/table-report.model';
import { createPaginationConfig, formatAmount, formatDate } from '@others/component/table/table.model';
import { AccordionModule } from 'primeng/accordion';
import { finalize } from 'rxjs/operators';
import { ProductAutocompleteComponent } from "src/app/shared/biz-components/product-autocomplete/product-autocomplete";

export interface Label {
  id: number,
  PLU_MagNo: string, // 商品管理碼
  PLU_Name: string,// 商品名稱
  Label_Qty: number // 標籤數量
  PLU_SalePrc: number // 商品售價
  PLU_Unit: string,// 商品單位
  PLU_OrgPLUNo: string,// 廠商貨號
  PLU_No: string,// 國際條碼
}

@Component({
  selector: 'app-tls51070-os',
  templateUrl: './tls51070-os.component.html',
  standalone: true,
  imports: [
    MenubarComponent,
    ButtonComponent,
    AccordionModule,
    NgIf,
    FormsModule,
    ReactiveFormsModule,
    TableReportComponent,
    TableEditComponent,
    ProductAutocompleteComponent
  ]
})
//處理 變價歷史紀錄/產生標籤檔
export class Tls51070OsComponent extends BasicCruPageComponent<Label> implements OnInit {
  public readonly tls51070Service = inject(Tls51070Service);
  private readonly exportLabelService = inject(ExportLabelService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly dropDown = inject(DropdownApiService);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild('labelTable') private readonly labelTable?: TableEditComponent;
  baseId = 0; //初始id
  state = globalThis.history.state; // 接收標頭
  queryPriceForm = this.formBuilder.group({
    KeyWord: ['', [Validators.maxLength(20), Validators.required]], // 20260112調整: 商品管理編號/國際條碼/廠商貨號都以KeyWord送出
    ...createPaginationConfig([{ field: 'PLU_MagNo', order: 1 }]), // 分頁和排序參數
  });
  totalRecords = 0;// 分頁和排序參數 // 排序需要
  lastQueryBody: any = null;
  labelData: Label[] = [];
  labelColumn: EditColumn[] = [
    {
      field: 'PLU_No', header: '國際條碼',
      width: '150px',
      type: 'input',
      onBlur: (rowData: IPOS2004DetailData, value: string, col: EditColumn, index: number) => this.onPLU_MagNoBlur(rowData, value, col, index),
      validate: [validateRequired],
    },
    { field: 'PLU_MagNo', header: '商品管理碼' },
    { field: 'PLU_Name', header: '商品名稱' },
    { field: 'Label_Qty', header: '標籤數量', width: '150px', type: 'inputNumber', validate: [validateRequired, validateNumber, validateMinNumber(1)] },
    { field: 'PLU_SalePrc', header: '商品售價' },
    { field: 'PLU_Unit', header: '商品單位' },
    { field: 'PLU_OrgPLUNo', header: '廠商貨號' },
  ];
  // ---------變價記錄 (price) 編輯表格 -------------------------------------------------------
  priceData: Label[] = [];
  selectedItems: Label[] = [];// 多選項目
  priceColumn1: ReportColumn[] = [
    { field: 'LOGO_Name', header: '品牌代碼' },
    { field: 'PLU_MagNo', header: '商品編號' },
    { field: 'PLU_Name', header: '品名' },
    { field: 'PLU_NO', header: '國際條碼' },
    { field: 'PLU_OrgPLUNo', header: '商品貨號' },
    { field: 'CAT_LName', header: '大分類' },
    { field: 'CAT_MName', header: '中分類' },
    { field: 'CAT_SName', header: '小分類' },
    { field: 'PLU_OrderPrc_POS2004', header: '標準進價', format: formatAmount },
    { field: 'PLU_SalePrc_POS2004', header: '商品售價', format: formatAmount },
  ];
  priceColumn2: ReportColumn[] = [
    { field: 'MAM_Date', header: '變價日期', format: formatDate },
    { field: 'MAM_NO', header: '變價單號' },
    { field: 'PLU_SalePrc', header: '變價前售價', format: formatAmount, align: 'right' },
    { field: 'MAM_UnitPrc', header: '變價後售價', format: formatAmount, align: 'right' },
    { field: 'PLU_OrderPrc', header: '變價前進價', format: formatAmount, align: 'right' },
    { field: 'MAM_OrderPrc', header: '變價後進價', format: formatAmount, align: 'right' },
  ];
  expandpriceLoading = false;

  ngOnInit(): void {
    this.initializePage('TLS51070');
    this.formTitle = this.state.destination == 'history' ? '商品變價紀錄' : '產生標籤檔';
  }

  onSubmitLabel(frm: FormGroup) {
    this.runQuery(frm, () => {
      this.tls51070Service.getLabelTLS51070(frm.value).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading = false)).subscribe(response => {
        const apiData: Omit<Label, 'id'>[] = response.Data || [];
        const newLabelData = apiData.map((item) => ({
          id: this.baseId + 1, // 你原本的表格有使用 id 作為唯一值
          ...item
        }));
        this.baseId += 1;
        this.labelData = [...this.labelData, ...newLabelData];
      });
    });
  }

  // 變價紀錄 查詢
  onSubmitPrice(frm: FormGroup) {
    this.runQuery(frm, () => {
      this.tls51070Service.queryTLS51070_PriceChangeRecord(frm.value).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading = false)).subscribe(response => {
        this.priceData = response.Data;
        this.totalRecords = response.TotalCount || this.priceData?.length || 0;
        this.lastQueryBody = frm.value;
        if (!this.priceData || this.priceData.length === 0) {
          this.messageService.infoBubble('該商品無變價紀錄');
        }
      });
    });
  }

  // 這頁是查詢/產生標籤用途，不是真正的新增或編輯存檔，
  // 不能用繼承來的 handleSubmit()（會被 isFormCreateable/isFormEditable 卡住，
  // 因為導頁進來時 crudstatus 一直是預設的 Read，永遠不會執行 callback）。
  private runQuery(frm: FormGroup, callback: () => void) {
    this.submitted = true;
    if (frm.invalid) {
      this.loading = false;
      return;
    }
    this.submitted = false;
    this.loading = true;
    callback();
  }

  // 匯出標籤檔
  exportLabel() {
    if (!this.labelData || this.labelData.length === 0) {
      this.messageService.errorBubble('尚未產生標籤資料，請先查詢後再匯出');
      return;
    }
    // 1. 取得所有必填欄位的 field 名稱
    const requiredFields = this.labelColumn.filter(col => col.validate?.includes(validateRequired)).map(col => col.field);
    const isAllValid = this.labelData.every((row) => {
      // 檢查該列中所有必填欄位是否有值 (排除 null, undefined, 空字串)
      return requiredFields.every(field => {
        const value = (row as any)[field];
        return value !== null && value !== undefined && value !== '';
      });
    });
    // 3. 根據檢查結果進行後續動作
    if (!isAllValid) {
      this.messageService.errorBubble('標籤資料有必填欄位未填寫，請檢查！');
      return;
    }
    const exportData = this.labelData.map(({ ...rest }) => {
      return {
        PLU_MagNo: rest.PLU_MagNo,
        PLU_Name: rest.PLU_Name,
        PLU_SalePrc: rest.PLU_SalePrc,
        Label_Qty: rest.Label_Qty,
        PLU_Unit: rest.PLU_Unit,
        PLU_OrgPLUNo: rest.PLU_OrgPLUNo,
        PLU_No: rest.PLU_No
      }
    });
    this.loading = true;
    this.exportLabelService.ExportLabel_Other(exportData).pipe(finalize(() => { this.loading = false })).subscribe();
  }

  onPLU_MagNoBlur(rowData: IPOS2004DetailData, value: string, col: EditColumn, index: number) {
    if (!value || value.trim() === '') {
      this.labelData.splice(index, 1);
      this.labelData = [...this.labelData];
      this.cdr.detectChanges();
      return;
    }
    setTimeout(() => {
      const body: Pos2004SearchKey = {
        SearchKey: value.trim()
      };
      this.dropDown.queryPOS2004_BySearchKey(body).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((results) => {
        // 以表格當下的列物件為準（含使用者在帶出前已鍵的標籤數量）；API 回來前列可能已位移，不用 blur 當下的 index
        const row = rowData as unknown as Label;
        const rowIndex = this.labelData.indexOf(row);
        if (rowIndex === -1) return; // 該列已被移除
        // 後端只回完全相符：條碼／管理編號命中 1 筆；廠商貨號對到多筆時回全部，要使用者改輸條碼
        if (results && results.length === 1) {
          const newData = results[0];
          Object.assign(row, {
            PLU_MagNo: newData.PLU_MagNo,
            PLU_No: newData.PLU_No,
            PLU_Name: newData.PLU_Name,
            PLU_SalePrc: newData.PLU_SalePrc,
            PLU_Unit: newData.PLU_Unit,
            PLU_OrgPLUNo: newData.PLU_OrgPLUNo
          });
          this.labelData = [...this.labelData];
          this.cdr.detectChanges();
        } else {
          this.messageService.errorBubble(results && results.length > 1
            ? '廠商貨號對到多筆商品，請改輸國際條碼'
            : '查無該商品資訊，已移除該行');
          // 游標正在被移除的這列（多半在數量格）才移到新增列，讓使用者能繼續鍵下一筆；已在別列或表格外就不動
          const rowKey = (row as unknown as Record<string, unknown>)['_TABLE_KEY'];
          const focusInRemovedRow = document.activeElement?.closest('tr')?.getAttribute('data-key') === String(rowKey);
          this.labelData.splice(rowIndex, 1);
          this.labelData = [...this.labelData];
          this.cdr.detectChanges();
          if (focusInRemovedRow && this.labelTable) {
            this.labelTable.focusFirstInput(this.labelTable._tableData.length - 1);
          }
        }
      });
    }, 50);
  }
}
