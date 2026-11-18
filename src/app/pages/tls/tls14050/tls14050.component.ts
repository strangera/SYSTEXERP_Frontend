import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { ContractBookmarkItem, ContractSearchItem, TemplateFileItem, TLS14050Service, UploadTemplateRequest } from '@service/api/tls/tls14050.service';
import { AccordionModule } from 'primeng/accordion';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { InputTextModule } from 'primeng/inputtext';
import { MenubarComponent } from '../../../shared/components/menubar/menubar.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { BasicQueryPageComponent } from '../../../shared/componentextends/basic-qpage/basic-query-page.component';

// 模板配置：6 個固定 slot
interface TemplateSlot {
  store_type: string;
  is_renewal: string;
  label: string;
  hint: string;
  hasWord: boolean;
  hasPdf: boolean;
  pdfLabel: string;
  wordItem?: TemplateFileItem;
  pdfItem?: TemplateFileItem;
}

@Component({
  selector: 'app-tls14050',
  templateUrl: './tls14050.component.html',
  styleUrl: './tls14050.component.scss',
  standalone: true,
  imports: [
    MenubarComponent, ButtonComponent, TranslateModule,
    AccordionModule, TableModule, TagModule, DatePipe,
    ReactiveFormsModule, InputTextModule,
  ],
})
export class TLS14050Component extends BasicQueryPageComponent<TemplateFileItem> implements OnInit {
  private readonly service = inject(TLS14050Service);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  // 書籤預覽
  searchForm = this.fb.group({ tlt_name: [''], tlt_no: [''], apply_no: [''] });
  searchResults: ContractSearchItem[] = [];
  bookmarkItems: ContractBookmarkItem[] = [];
  searchLoading = false;
  bookmarkLoading = false;
  selectedContract: ContractSearchItem | null = null;
  showOnlyFilled = false;
  bookmarkFilter = '';

  get displayedBookmarkItems(): ContractBookmarkItem[] {
    let items = this.showOnlyFilled ? this.bookmarkItems.filter(b => !!b.value) : this.bookmarkItems;
    if (this.bookmarkFilter) {
      const f = this.bookmarkFilter.toLowerCase();
      items = items.filter(b =>
        b.label.toLowerCase().includes(f) ||
        b.bookmarkName.toLowerCase().includes(f) ||
        (b.value ?? '').toLowerCase().includes(f)
      );
    }
    return items;
  }

  slots: TemplateSlot[] = [
    { store_type: '3', is_renewal: 'N', label: '臨時櫃租賃契約書（新約）', hint: '1-1_臨時櫃租賃契約書',          hasWord: true, hasPdf: true,  pdfLabel: '進駐廠商營運管理規範', },
    { store_type: '3', is_renewal: 'R', label: '臨時櫃租賃契約書（續約）', hint: '1-1_臨時櫃租賃契約書',          hasWord: true, hasPdf: true,  pdfLabel: '進駐廠商營運管理規範', },
    { store_type: '1', is_renewal: 'N', label: '租賃契約書（新約）',        hint: '2_租賃契約書-第一次簽約 P1~P2', hasWord: true, hasPdf: true,  pdfLabel: '租賃契約書附件',       },
    { store_type: '1', is_renewal: 'R', label: '租賃契約書（續約）',        hint: '3_租賃契約書-續約',            hasWord: true, hasPdf: false, pdfLabel: '',                    },
    { store_type: '2', is_renewal: 'N', label: '交易合約書（新約）',        hint: '4_交易合約書-第一次簽約 P1~P2', hasWord: true, hasPdf: true,  pdfLabel: '交易合約書附件',       },
    { store_type: '2', is_renewal: 'R', label: '交易合約書（續約）',        hint: '5_交易合約書-續約',            hasWord: true, hasPdf: false, pdfLabel: '',                    },
  ];

  // 書籤對照表（category 相同的項目必須連續排列）
  readonly bookmarks: { category: string; name: string; desc: string }[] = [
    // ── 基本資訊 ────────────────────────────────────────────────────────────────
    { category: '基本資訊', name: 'bdate',                desc: '契約起始日（民國年月日）' },
    { category: '基本資訊', name: 'edate',                desc: '契約截止日（民國年月日）' },
    { category: '基本資訊', name: 'floor',                desc: '樓層' },
    { category: '基本資訊', name: 'location_no',          desc: '店位編號' },
    { category: '基本資訊', name: 'space',                desc: '坪數' },
    { category: '基本資訊', name: 'name / name2',         desc: '櫃位名稱（同值，供同一份模板出現兩次時使用）' },
    { category: '基本資訊', name: 'sclass',               desc: '品項用途（小分類名稱）' },
    { category: '基本資訊', name: 'versionYear',          desc: '版本年份（系統自動，例：2026年初版）' },
    // ── 商業條件 ────────────────────────────────────────────────────────────────
    { category: '商業條件', name: 'cagTaxtype1 / 2',          desc: '商品稅別 checkbox（含稅 / 除稅）' },
    { category: '商業條件', name: 'memberChk_1 / 2',           desc: '全館消費集點參加 checkbox（是 / 否）' },
    { category: '商業條件', name: 'limitAmtChk1/2、limitAmt1/2', desc: '包底營業額 checkbox（期間包/月包）+ 金額' },
    { category: '商業條件', name: 'totalAmtVendorChk、totalAmtVendor', desc: '目標營業額 checkbox + 金額' },
    { category: '商業條件', name: 'baseRentChk、baseRent',     desc: '固定租金 checkbox + 金額' },
    { category: '商業條件', name: 'cagChargeRate',             desc: '抽成率（%）' },
    // ── 信用卡 ───────────────────────────────────────────────────────────────────
    { category: '信用卡', name: 'creditCardLandlord / creditCardTenant', desc: '信用卡設備（甲方提供 / 廠商提供）checkbox' },
    { category: '信用卡', name: 'p14 / p15 / p16 / p17', desc: '信用卡分期費率（3/6/12/18期，%）' },
    { category: '信用卡', name: 'd28Label、p33',           desc: '二十四期備註與費率（有勾時自動填入）' },
    { category: '信用卡', name: 'p_profit',               desc: '檔期營業額手續費（例：檔期營業額2.5%）' },
    { category: '信用卡', name: 'p_refund',               desc: '兌回手續費（例：兌回0.5%）' },
    // ── 有價券條款 ───────────────────────────────────────────────────────────────
    { category: '有價券條款', name: 'p29 / p30 / p31 / p32', desc: '有價券條款（有勾才填，含完整條款文字）' },
    { category: '有價券條款', name: 'p29chk / p31chk',        desc: '有價券條款（僅 ■/□ 符號，文字由 Word 模板自行撰寫）' },
    // ── 動態表格 ────────────────────────────────────────────────────────────────
    { category: '動態表格', name: 'table1',           desc: '動態扣款表格（5欄，依 print_area=\'table1\'）' },
    { category: '動態表格', name: 'table1A',          desc: '動態扣款表格（3欄含浮動標籤，依 print_area=\'table1\'）' },
    { category: '動態表格', name: 'table2',           desc: '動態扣款表格（4欄，依 print_area=\'table2\'）' },
    { category: '動態表格', name: '其他 print_area 值', desc: 'fareData 按 print_area 分組後的扣款明細文字' },
  ];

  ngOnInit(): void {
    this.initializePage('TLS14050', '', this.formBuilder.group({}), () => {});
    this.loadList();
  }

  private loadList(): void {
    this.loading = true;
    this.service.getTLS14050List().pipe(
      this.withLoading(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(res => {
      const items: TemplateFileItem[] = res.Data ?? [];
      this.slots = this.slots.map(slot => ({
        ...slot,
        wordItem: items.find(i => i.store_type === slot.store_type && i.is_renewal === slot.is_renewal && i.file_type === 'W'),
        pdfItem:  items.find(i => i.store_type === slot.store_type && i.is_renewal === slot.is_renewal && i.file_type === 'P'),
      }));
    });
  }

  onUpload(slot: TemplateSlot, fileType: 'W' | 'P'): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = fileType === 'W' ? '.docx' : '.pdf';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = (reader.result as string).split(',')[1];
        const payload: UploadTemplateRequest = {
          store_type: slot.store_type,
          is_renewal: slot.is_renewal,
          file_type:  fileType,
          file_name:  file.name,
          file_data:  base64,
        };
        this.loading = true;
        this.service.uploadTLS14050(payload).pipe(
          this.withLoading(),
          takeUntilDestroyed(this.destroyRef),
        ).subscribe(() => {
          this.messageService.successBubble('上傳成功');
          this.loadList();
        });
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  onSearchContracts(): void {
    const { tlt_name, tlt_no, apply_no } = this.searchForm.value;
    if (!tlt_name && !tlt_no && !apply_no) return;
    this.searchLoading = true;
    this.searchResults = [];
    this.bookmarkItems = [];
    this.selectedContract = null;
    this.service.searchContracts({ tlt_name: tlt_name ?? undefined, tlt_no: tlt_no ?? undefined, apply_no: apply_no ?? undefined })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: res => { this.searchResults = res.Data ?? []; this.searchLoading = false; }, error: () => { this.searchLoading = false; } });
  }

  onSelectContract(row: ContractSearchItem): void {
    this.selectedContract = row;
    this.bookmarkItems = [];
    this.bookmarkLoading = true;
    this.service.previewBookmarks(row.talent_id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: res => { this.bookmarkItems = res.Data ?? []; this.bookmarkLoading = false; }, error: () => { this.bookmarkLoading = false; } });
  }

  onDownload(slot: TemplateSlot, fileType: 'W' | 'P'): void {
    const item = fileType === 'W' ? slot.wordItem : slot.pdfItem;
    if (!item) return;
    this.service.downloadTLS14050Template({
      store_type: slot.store_type,
      is_renewal: slot.is_renewal,
      file_type:  fileType,
    }).pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe(res => {
      const d = res.Data;
      if (!d?.FileData) return;
      const mimeType = fileType === 'W'
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : 'application/pdf';
      const bytes = atob(d.FileData);
      const arr = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
      const blob = new Blob([arr], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = d.FileName ?? item.file_name;
      document.body.appendChild(a); a.click();
      URL.revokeObjectURL(url); document.body.removeChild(a);
    });
  }
}
