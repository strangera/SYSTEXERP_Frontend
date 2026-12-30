import { AsyncPipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import {
  TLS42030Data,
  TLS42030Menu,
  TLS42030Product,
  TLS42030Service,
} from '@service/api/tls/tls42030.service';
import { getSYS1000Options$ } from '@service/system/sys1000.service';
import { DropdownApiService } from '@service/utility/dropdown-api.service';
import { CRUDStatus } from '@shared/models/system/CRUDstatus';
import { BasicCruPageComponent } from '@shared/componentextends/basic-crupage/basic-cru-page.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { DialogComponent } from '@shared/components/dialog/dialog.component';
import { DropdownComponent } from '@shared/components/dropdown/dropdown.component';
import { InputNumberComponent } from '@shared/components/input-number/input-number.component';
import { InputTextComponent } from '@shared/components/input-text/input-text.component';
import { MenubarComponent } from '@shared/components/menubar/menubar.component';
import { formatDate } from '@shared/components/table-report/table-report.model';
import { ButtonModule } from 'primeng/button';
import { PanelModule } from 'primeng/panel';
import { TableModule } from 'primeng/table';

interface MenuOption {
  label: string;
  value: number;
  menu: TLS42030Menu;
}

/** 依商品管理碼排序，相同再依菜單序號 */
const sortByMagNo = (list: TLS42030Product[]): TLS42030Product[] =>
  [...list].sort((a, b) => (a.PLU_MagNo ?? '').localeCompare(b.PLU_MagNo ?? '') || a.SBM_SeqNo - b.SBM_SeqNo);

@Component({
  selector: 'app-tls42030-cru',
  templateUrl: './tls42030-cru.component.html',
  standalone: true,
  imports: [
    MenubarComponent,
    ButtonComponent,
    PanelModule,
    FormsModule,
    ReactiveFormsModule,
    DropdownComponent,
    InputTextComponent,
    InputNumberComponent,
    DialogComponent,
    TableModule,
    ButtonModule,
    TranslateModule,
    AsyncPipe,
    DecimalPipe,
  ],
})
export class TLS42030CRUComponent extends BasicCruPageComponent<TLS42030Data> implements OnInit {
  private readonly service = inject(TLS42030Service);
  private readonly dropdown = inject(DropdownApiService);
  private readonly destroyRef = inject(DestroyRef);

  dataForm = this.formBuilder.group({
    SBM_Type: [null as string | null, Validators.required],
    TLT_No: [null as string | null, Validators.required],
    MenuID: [null as number | null, Validators.required],
    SBM_BegDate: [{ value: '', disabled: true }],
    SBM_EndDate: [{ value: '', disabled: true }],
    SBM_ClsNo: [null as string | null, [Validators.required, Validators.maxLength(12), Validators.pattern(/^[^;]*$/)]],
    SBM_ClsName: [null as string | null, [Validators.required, Validators.maxLength(20)]],
    SBM_BtnNo: [null as number | null, [Validators.required, Validators.min(1)]],
  });

  menuTypeOptions$ = getSYS1000Options$(this.systemDataService, 'SBM_Type');
  tltNoOptions = this.dropdown.queryTltTalent();
  menuOptions = signal<MenuOption[]>([]);
  /** 已選了菜單類別＋專櫃，但 24220 沒有任何菜單 */
  noMenu = signal(false);

  /** 同一張菜單的其他分類，存檔前擋分類碼／按鍵序號重複 */
  private siblings: TLS42030Data[] = [];
  /** 菜單期間下拉的請求序號：快速切換時只採用最後一次的回應 */
  private menuReqSeq = 0;

  /** 本分類的商品 */
  products = signal<TLS42030Product[]>([]);

  /** 修改／查看時讀到的分類(含菜單鍵) */
  private detail: TLS42030Data | null = null;

  // 挑商品彈窗
  pickerVisible = false;
  pickerLoading = false;
  pickerRows: TLS42030Product[] = [];
  pickerSelection: TLS42030Product[] = [];

  ngOnInit(): void {
    this.initializePage('TLS42030');
    this.dataForm.controls.SBM_Type.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.onMenuKeyChange());
    this.dataForm.controls.TLT_No.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.onMenuKeyChange());
    this.dataForm.controls.MenuID.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => this.onMenuChange(id));
    if (this.crudstatus !== CRUDStatus.Create) this.loadDetail();
  }

  private loadDetail(): void {
    const id = this.rowdata?.ID;
    if (!id) {
      this.messageService.warnBubble('缺少識別碼，無法載入資料。');
      return;
    }
    this.loading = true;
    this.service.getTLS42030(id).pipe(this.withLoading(), takeUntilDestroyed(this.destroyRef)).subscribe(res => {
      const d = res.Data;
      if (!d) {
        this.messageService.warnBubble('查無此筆資料。');
        return;
      }
      this.detail = d;
      this.dataForm.patchValue({
        SBM_Type: d.SBM_Type?.trim(),
        TLT_No: d.TLT_No?.trim(),
        SBM_ClsNo: d.SBM_ClsNo?.trim(),
        SBM_ClsName: d.SBM_ClsName,
        SBM_BtnNo: d.SBM_BtnNo,
      }, { emitEvent: false });
      this.loadMenus(d.MenuID);
      this.products.set(sortByMagNo(d.Products ?? []));
      // 菜單與分類碼存檔後不可改；查看模式整張鎖住（不發 valueChanges，免得觸發換菜單）
      const quiet = { emitEvent: false };
      this.dataForm.controls.SBM_Type.disable(quiet);
      this.dataForm.controls.TLT_No.disable(quiet);
      this.dataForm.controls.MenuID.disable(quiet);
      this.dataForm.controls.SBM_ClsNo.disable(quiet);
      if (this.isFormReadable) this.dataForm.disable(quiet);
    });
  }

  private onMenuKeyChange(): void {
    this.dataForm.controls.MenuID.setValue(null);
    this.loadMenus(null);
  }

  /** 依菜單類別＋專櫃載入 24220 菜單期間；selectId 有值時載入後選定它 */
  private loadMenus(selectId: number | null): void {
    const { SBM_Type, TLT_No } = this.dataForm.getRawValue();
    const seq = ++this.menuReqSeq;
    this.menuOptions.set([]);
    this.noMenu.set(false);
    if (!SBM_Type || !TLT_No) return;
    this.service.queryMenuDropDown(SBM_Type, TLT_No).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(res => {
      if (seq !== this.menuReqSeq) return;
      const options = (res.Data ?? []).map(m => ({
        label: `${formatDate(m.SBM_BegDate)} ～ ${formatDate(m.SBM_EndDate)}`,
        value: m.ID,
        menu: m,
      }));
      this.menuOptions.set(options);
      this.noMenu.set(options.length === 0);
      if (selectId) {
        this.dataForm.controls.MenuID.setValue(selectId, { emitEvent: false });
        this.setMenuDates(selectId);
        this.loadSiblings(selectId);
      }
    });
  }

  private onMenuChange(id: number | null): void {
    this.setMenuDates(id);
    this.loadSiblings(id);
    // 商品屬於菜單，換菜單就清掉；修改/查看時菜單已鎖，下拉載入選項回寫值也會觸發這裡，不可清
    if (this.crudstatus === CRUDStatus.Create) this.products.set([]);
  }

  private setMenuDates(id: number | null): void {
    const menu = this.menuOptions().find(o => o.value === id)?.menu;
    this.dataForm.patchValue({
      SBM_BegDate: menu ? formatDate(menu.SBM_BegDate) : '',
      SBM_EndDate: menu ? formatDate(menu.SBM_EndDate) : '',
    }, { emitEvent: false });
  }

  /** 載入同一張菜單的其他分類（修改時排除自己） */
  private loadSiblings(id: number | null): void {
    this.siblings = [];
    const menu = this.menuOptions().find(o => o.value === id)?.menu;
    if (!menu || this.isFormReadable) return;
    // 不帶日期條件（日期經時區轉換後比對會失準），同菜單改在下面用 MID/分店/起日比對
    this.service.queryTLS42030({ menuType: [menu.SBM_Type], TLT_No: [menu.TLT_No], pageSize: 1000, pageIndex: 1 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(res => {
      if (this.dataForm.getRawValue().MenuID !== id) return;
      this.siblings = (res.Data ?? []).filter(c =>
        c.MID === menu.MID && c.STO_No?.trim() === menu.STO_No?.trim() && formatDate(c.SBM_BegDate) === formatDate(menu.SBM_BegDate)
        && c.ID !== this.detail?.ID);
    });
  }

  get canEditProducts(): boolean {
    return this.isFormCreateable || this.isFormEditable;
  }

  openPicker(): void {
    const menuId = this.dataForm.getRawValue().MenuID;
    if (!menuId) {
      this.messageService.warnBubble('請先選擇菜單期間');
      return;
    }
    const clsNo = this.detail?.SBM_ClsNo?.trim() ?? null;
    this.pickerVisible = true;
    this.pickerSelection = [];
    this.pickerRows = [];
    this.pickerLoading = true;
    this.service.queryProduct(menuId, clsNo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        this.pickerRows = sortByMagNo(res.Data ?? []);
        this.pickerLoading = false;
      },
      error: () => (this.pickerLoading = false),
    });
  }

  /** 已在本分類的商品不能再勾 */
  inClass = (row: TLS42030Product): boolean => this.products().some(p => p.SBM_SeqNo === row.SBM_SeqNo);

  isPickable = (event: { data: TLS42030Product }): boolean => !this.inClass(event.data);

  addPicked(): void {
    const picked = this.pickerSelection.filter(r => !this.inClass(r));
    if (!picked.length) {
      this.messageService.warnBubble('請勾選要加入的商品');
      return;
    }
    this.products.update(list => sortByMagNo([...list, ...picked]));
    this.pickerVisible = false;
  }

  removeProduct(row: TLS42030Product): void {
    this.products.update(list => list.filter(p => p.SBM_SeqNo !== row.SBM_SeqNo));
  }

  onSubmit(frm: FormGroup): void {
    this.handleSubmit(frm, () => {
      const products = this.products();
      if (!products.length) {
        this.messageService.errorBubble('分類至少要有一個商品');
        this.loading = false;
        return;
      }
      const dupMag = products
        .map(p => p.PLU_MagNo?.trim())
        .find((m, i, arr) => !!m && arr.indexOf(m) !== i);
      if (dupMag) {
        this.messageService.errorBubble(`商品管理碼 ${dupMag} 在本分類重複`);
        this.loading = false;
        return;
      }
      const v = this.dataForm.getRawValue();
      if (v.SBM_BtnNo === null || !Number.isInteger(Number(v.SBM_BtnNo)) || Number(v.SBM_BtnNo) < 1) {
        this.messageService.errorBubble('按鍵序號必須是大於等於 1 的整數');
        this.loading = false;
        return;
      }
      const clsNo = (v.SBM_ClsNo ?? '').trim();
      const sameCls = this.siblings.find(c => c.SBM_ClsNo?.trim().toUpperCase() === clsNo.toUpperCase());
      if (this.crudstatus === CRUDStatus.Create && sameCls) {
        this.messageService.errorBubble(`分類代碼 ${clsNo} 已存在於此菜單(分類名稱：${sameCls.SBM_ClsName})`);
        this.loading = false;
        return;
      }
      const sameBtn = this.siblings.find(c => Number(c.SBM_BtnNo) === Number(v.SBM_BtnNo));
      if (sameBtn) {
        this.messageService.errorBubble(`按鍵序號 ${v.SBM_BtnNo} 已被此菜單的分類 ${sameBtn.SBM_ClsNo} ${sameBtn.SBM_ClsName} 使用`);
        this.loading = false;
        return;
      }
      const seqNos = products.map(p => p.SBM_SeqNo);
      const req$ = this.crudstatus === CRUDStatus.Create
        ? this.service.insertTLS42030({
          MenuID: v.MenuID!,
          SBM_ClsNo: clsNo,
          SBM_ClsName: (v.SBM_ClsName ?? '').trim(),
          SBM_BtnNo: v.SBM_BtnNo,
          SeqNos: seqNos,
        })
        : this.service.updateTLS42030({
          ID: this.detail!.ID,
          STO_No: this.detail!.STO_No,
          SBM_Type: this.detail!.SBM_Type,
          TLT_No: this.detail!.TLT_No,
          SBM_BegDate: this.detail!.SBM_BegDate,
          SBM_ClsNo: this.detail!.SBM_ClsNo,
          SBM_ClsName: (v.SBM_ClsName ?? '').trim(),
          SBM_BtnNo: v.SBM_BtnNo,
          SeqNos: seqNos,
        });
      req$.pipe(this.withLoading(), takeUntilDestroyed(this.destroyRef)).subscribe(res => {
        this.messageService.successBubble(res.Message || '儲存成功');
        this.onCancel();
      });
    });
  }
}
