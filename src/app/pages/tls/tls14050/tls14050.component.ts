import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import {
  ContractBookmarkItem, ContractSearchItem, TemplateFileItem, TLS14050Service, UploadTemplateRequest,
} from '@service/api/tls/tls14050.service';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { MenubarComponent } from '../../../shared/components/menubar/menubar.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { BasicQueryPageComponent } from '../../../shared/componentextends/basic-qpage/basic-query-page.component';

/** 一種合約類型（新約/續約各一份 Word，PDF 視類型而定） */
interface TemplateGroup {
  store_type: string;
  title: string;
  subtitle: string;
  pdfLabel: string;
  /** 哪些版本需要 PDF 附件 */
  pdfFor: ('N' | 'R')[];
}

/** 書籤字典的一列 */
interface DictRow {
  category: string;
  name: string;
  desc: string;
  /** null = 尚未選合約 */
  value: string | null;
  /** 顯示方式：text=一般 table=表格內容（每行「欄名：值」） unassigned=未設定 Print_Area 不會列印 */
  kind: 'text' | 'table' | 'unassigned';
}

/** 表格內容的一格 */
interface TableCell {
  name: string;
  value: string;
}

interface DictCategory {
  key: string;
  icon: string;
  hint?: string;
}

type FileType = 'W' | 'P';
type Renewal = 'N' | 'R';

const CAT_RAW = '合約主檔欄位';
const CAT_FARE = '費用明細';

@Component({
  selector: 'app-tls14050',
  templateUrl: './tls14050.component.html',
  styleUrl: './tls14050.component.scss',
  standalone: true,
  imports: [
    MenubarComponent, ButtonComponent, TranslateModule,
    TableModule, TooltipModule, DatePipe, NgTemplateOutlet,
    ReactiveFormsModule, InputTextModule,
  ],
})
export class TLS14050Component extends BasicQueryPageComponent<TemplateFileItem> implements OnInit {
  private readonly service = inject(TLS14050Service);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  /** 模板內顯示 {{ }} 字面用（避免被 Angular 當成插值） */
  readonly L = '{{';
  readonly R = '}}';

  // ── 模板檔案 ───────────────────────────────────────────────────────────────
  readonly templateGroups: TemplateGroup[] = [
    { store_type: '3', title: '臨時櫃租賃契約書', subtitle: '臨時櫃 / 特賣會 / 虛擬櫃', pdfLabel: '進駐廠商營運管理規範', pdfFor: ['N', 'R'] },
    { store_type: '1', title: '租賃契約書',       subtitle: '正櫃・專櫃',             pdfLabel: '租賃契約書附件',       pdfFor: ['N'] },
    { store_type: '2', title: '交易合約書',       subtitle: '正櫃・自營',             pdfLabel: '交易合約書附件',       pdfFor: ['N'] },
  ];
  readonly renewals: { key: Renewal; label: string }[] = [
    { key: 'N', label: '新約' },
    { key: 'R', label: '續約' },
  ];
  readonly templateFiles = signal<TemplateFileItem[]>([]);
  readonly uploadedCount = computed(() => this.templateFiles().length);
  readonly requiredCount = this.templateGroups.reduce((n, g) => n + 2 + g.pdfFor.length, 0);

  // ── 書籤字典 ───────────────────────────────────────────────────────────────
  searchForm = this.fb.group({ tlt_name: [''], tlt_no: [''], apply_no: [''] });
  readonly searchResults = signal<ContractSearchItem[]>([]);
  readonly searchLoading = signal(false);
  readonly searched = signal(false);
  readonly selectedContract = signal<ContractSearchItem | null>(null);
  readonly bookmarkItems = signal<ContractBookmarkItem[]>([]);
  readonly bookmarkLoading = signal(false);

  readonly activeCategory = signal<string>('全部');
  readonly keyword = signal('');
  readonly onlyFilled = signal(false);

  readonly categories: DictCategory[] = [
    { key: '基本資訊',     icon: 'pi pi-info-circle' },
    { key: '抽成與租金',   icon: 'pi pi-percentage' },
    { key: '金額條件',     icon: 'pi pi-dollar' },
    { key: '信用卡',       icon: 'pi pi-credit-card' },
    { key: '有價券條款',   icon: 'pi pi-ticket' },
    { key: '動態表格',     icon: 'pi pi-table', hint: '書籤需單獨佔一個段落，列印時整段替換成 Word 表格；實際值為表格內容預覽，空白代表此合約不會產生該表格' },
    { key: CAT_FARE,       icon: 'pi pi-list', hint: '書籤名稱 = APS1003.Print_Area 值，內容為該區合約費用；標示「不會列印」的項目請到 APS1003 設定 Print_Area。需選合約才會列出' },
    { key: CAT_RAW,        icon: 'pi pi-database', hint: 'TLTTALENT 原始欄位（未格式化）；需選合約才會列出' },
  ];

  /** 系統計算型書籤說明（一個書籤一列） */
  private readonly catalog: Omit<DictRow, 'value' | 'kind'>[] = [
    // 基本資訊
    { category: '基本資訊', name: 'name',        desc: '櫃位名稱' },
    { category: '基本資訊', name: 'name2',       desc: '櫃位名稱（同值，模板第二次出現時使用）' },
    { category: '基本資訊', name: 'bdate',       desc: '契約起始日（民國，例：115年09月01日）' },
    { category: '基本資訊', name: 'edate',       desc: '契約截止日（民國）' },
    { category: '基本資訊', name: 'floor',       desc: '樓層（多個以「、」分隔）' },
    { category: '基本資訊', name: 'location_no', desc: '店位編號' },
    { category: '基本資訊', name: 'space',       desc: '坪數' },
    { category: '基本資訊', name: 'sclass',      desc: '品項用途（小分類名稱）' },
    { category: '基本資訊', name: 'versionYear', desc: '版本年份（例：2026年初版）' },
    // 抽成與租金
    { category: '抽成與租金', name: 'purchaseItem', desc: '進貨項目（櫃位名稱 + 小分類名稱）' },
    { category: '抽成與租金', name: 'costRate',     desc: '成本率（品牌標準進貨折數，含 %）' },
    { category: '抽成與租金', name: 'singleRate',   desc: '單一抽成（數字，非單一抽成時為 X；% 由模板撰寫）' },
    { category: '抽成與租金', name: 'commTypeText', desc: '抽成方式整段：■層級抽成□分類抽成□折扣抽成' },
    { category: '抽成與租金', name: 'levelChk',     desc: '層級抽成 ■/□（階梯式抽成、包底加階梯）' },
    { category: '抽成與租金', name: 'classChk',     desc: '分類抽成 ■/□（抽成類別 > 1 筆）' },
    { category: '抽成與租金', name: 'discountChk',  desc: '折扣抽成 ■/□（有非正品折扣抽成率）' },
    { category: '抽成與租金', name: 'fixedRentChk', desc: '■1.固定租金（固定租金、底租抽成取高者）' },
    { category: '抽成與租金', name: 'commRentChk',  desc: '■2.抽成租金（非固定租金）' },
    { category: '抽成與租金', name: 'cagChargeRate', desc: '正品抽成率（數字）' },
    // 金額條件
    { category: '金額條件', name: 'limitAmtYear',      desc: '包底營業額・契約期間每年（元，例：62,000,000；取第一個帳務年度）' },
    { category: '金額條件', name: 'limitAmtYearWan',   desc: '包底營業額・契約期間每年（萬元數字，例：6,200；「萬元」由模板撰寫）' },
    { category: '金額條件', name: 'limitAmtChk1',      desc: '包底營業額・期間包 ■/□' },
    { category: '金額條件', name: 'limitAmt1',         desc: '包底營業額・期間包金額（元）' },
    { category: '金額條件', name: 'limitAmt1Wan',      desc: '包底營業額・期間包金額（萬元數字）' },
    { category: '金額條件', name: 'limitAmtChk2',      desc: '包底營業額・月包 ■/□' },
    { category: '金額條件', name: 'limitAmt2',         desc: '包底營業額・月包金額（元，總額 ÷ 月數）' },
    { category: '金額條件', name: 'limitAmt2Wan',      desc: '包底營業額・月包金額（萬元數字）' },
    { category: '金額條件', name: 'totalAmtVendorChk', desc: '目標營業額 ■/□' },
    { category: '金額條件', name: 'totalAmtVendor',    desc: '目標營業額（元）' },
    { category: '金額條件', name: 'totalAmtVendorWan', desc: '目標營業額（萬元數字，例：8,200）' },
    { category: '金額條件', name: 'baseRentChk',       desc: '固定租金 ■/□' },
    { category: '金額條件', name: 'baseRent',          desc: '固定租金（元）' },
    { category: '金額條件', name: 'cagTaxtype1',       desc: '商品稅別・應稅 ■/□' },
    { category: '金額條件', name: 'cagTaxtype2',       desc: '商品稅別・免稅 ■/□' },
    { category: '金額條件', name: 'memberChk_1',       desc: '全館消費集點・參加 ■/□' },
    { category: '金額條件', name: 'memberChk_2',       desc: '全館消費集點・不參加 ■/□' },
    // 信用卡
    { category: '信用卡', name: 'creditCardLandlord', desc: '信用卡設備・甲方提供 ■/□' },
    { category: '信用卡', name: 'creditCardTenant',   desc: '信用卡設備・廠商提供 ■/□' },
    { category: '信用卡', name: 'p14',      desc: '分期費率・3 期' },
    { category: '信用卡', name: 'p15',      desc: '分期費率・6 期' },
    { category: '信用卡', name: 'p16',      desc: '分期費率・12 期' },
    { category: '信用卡', name: 'p17',      desc: '分期費率・18 期' },
    { category: '信用卡', name: 'd28Label', desc: '二十四期標籤（有勾才顯示）' },
    { category: '信用卡', name: 'p33',      desc: '分期費率・24 期' },
    { category: '信用卡', name: 'p_profit', desc: '檔期營業額手續費（例：檔期營業額2.5%）' },
    { category: '信用卡', name: 'p_refund', desc: '兌回手續費（例：兌回0.5%）' },
    // 有價券條款
    { category: '有價券條款', name: 'p29',    desc: '第 1 款完整文字（含 ■/□）' },
    { category: '有價券條款', name: 'p30',    desc: '第 2 款完整文字（含 ■/□）' },
    { category: '有價券條款', name: 'p31',    desc: '第 2 款 (1) 完整文字（含 ■/□）' },
    { category: '有價券條款', name: 'p32',    desc: '第 2 款 (2) 完整文字（含 ■/□）' },
    { category: '有價券條款', name: 'p29chk', desc: '第 1 款 ■/□（文字由模板撰寫）' },
    { category: '有價券條款', name: 'p31chk', desc: '第 2 款 (1) ■/□（文字由模板撰寫）' },
    // 動態表格
    { category: '動態表格', name: 'table1A', desc: '固定項目表格（APS1003 Print_Area=table1 且 is_pinned；有浮動說明者為 3 列）' },
    { category: '動態表格', name: 'table1',  desc: '扣款表格（Print_Area=table1 中合約有設定金額的項目，固定 + 非固定，沒值不印；每列 5 欄）' },
    { category: '動態表格', name: 'table2',  desc: '活動費用表格（Print_Area=table2，每列 4 欄）' },
  ];

  private readonly tableNames = new Set(['table1A', 'table1', 'table2']);

  private readonly catalogNames = new Set(this.catalog.map(c => c.name));

  /** 合併說明 + 實際值 */
  readonly allRows = computed<DictRow[]>(() => {
    const items = this.bookmarkItems();
    const hasContract = !!this.selectedContract();
    const valueMap = new Map(items.map(i => [i.bookmarkName, i.value ?? '']));

    const rows: DictRow[] = this.catalog.map(c => ({
      ...c,
      value: hasContract ? (valueMap.get(c.name) ?? '') : null,
      kind: this.tableNames.has(c.name) ? 'table' : 'text',
    }));

    // 費用明細：計算型但不在說明清單裡的（Print_Area 動態 key）
    items
      .filter(i => i.source === 'computed' && !this.catalogNames.has(i.bookmarkName))
      .forEach(i => rows.push({
        category: CAT_FARE, name: i.bookmarkName, kind: 'text',
        desc: `APS1003 Print_Area = ${i.bookmarkName} 的費用，每項一行`, value: i.value ?? '',
      }));

    // 有費用但未設定 Print_Area → 不會出現在契約書
    items
      .filter(i => i.source === 'unassigned')
      .forEach(i => rows.push({
        category: CAT_FARE, name: i.bookmarkName, kind: 'unassigned',
        desc: `${i.label}（APS1003 未設定 Print_Area，契約書不會列印）`, value: i.value ?? '',
      }));

    // 原始欄位：被同名計算型覆蓋的不列（列印時實際用的是計算值）
    items
      .filter(i => i.source === 'raw' && !this.catalogNames.has(i.bookmarkName))
      .forEach(i => rows.push({ category: CAT_RAW, name: i.bookmarkName, desc: i.label, value: i.value ?? '', kind: 'text' }));

    return rows;
  });

  readonly categoryCounts = computed(() => {
    const m = new Map<string, number>();
    for (const r of this.allRows()) m.set(r.category, (m.get(r.category) ?? 0) + 1);
    return m;
  });

  readonly filledCount = computed(() => this.allRows().filter(r => !!r.value).length);

  readonly displayedRows = computed(() => {
    const cat = this.activeCategory();
    const kw = this.keyword().trim().toLowerCase();
    const onlyFilled = this.onlyFilled() && !!this.selectedContract();
    return this.allRows().filter(r =>
      (cat === '全部' || r.category === cat) &&
      (!onlyFilled || !!r.value) &&
      (!kw || r.name.toLowerCase().includes(kw) || r.desc.toLowerCase().includes(kw) || (r.value ?? '').toLowerCase().includes(kw)),
    );
  });

  ngOnInit(): void {
    this.initializePage('TLS14050', '', this.formBuilder.group({}), () => undefined);
    this.loadList();
  }

  // ── 模板檔案 ───────────────────────────────────────────────────────────────

  fileOf(storeType: string, renewal: Renewal, fileType: FileType): TemplateFileItem | undefined {
    return this.templateFiles().find(i => i.store_type === storeType && i.is_renewal === renewal && i.file_type === fileType);
  }

  private loadList(): void {
    this.loading = true;
    this.service.getTLS14050List().pipe(
      this.withLoading(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(res => this.templateFiles.set(res.Data ?? []));
  }

  onUpload(storeType: string, renewal: Renewal, fileType: FileType): void {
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
          store_type: storeType,
          is_renewal: renewal,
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

  onDownload(storeType: string, renewal: Renewal, fileType: FileType): void {
    const item = this.fileOf(storeType, renewal, fileType);
    if (!item) return;
    this.service.downloadTLS14050Template({ store_type: storeType, is_renewal: renewal, file_type: fileType })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(res => {
        const d = res.Data;
        if (!d?.FileData) return;
        const mimeType = fileType === 'W'
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'application/pdf';
        const bytes = atob(d.FileData);
        const arr = new Uint8Array(bytes.length);
        for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([arr], { type: mimeType }));
        const a = document.createElement('a');
        a.href = url;
        a.download = d.FileName ?? item.file_name;
        document.body.appendChild(a);
        a.click();
        URL.revokeObjectURL(url);
        document.body.removeChild(a);
      });
  }

  // ── 書籤字典 ───────────────────────────────────────────────────────────────

  onSearchContracts(): void {
    const { tlt_name, tlt_no, apply_no } = this.searchForm.value;
    if (!tlt_name && !tlt_no && !apply_no) {
      this.messageService.warnBubble('請至少輸入一個搜尋條件');
      return;
    }
    this.searchLoading.set(true);
    this.searchResults.set([]);
    this.service.searchContracts({ tlt_name: tlt_name || undefined, tlt_no: tlt_no || undefined, apply_no: apply_no || undefined })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => { this.searchResults.set(res.Data ?? []); this.searched.set(true); this.searchLoading.set(false); },
        error: () => this.searchLoading.set(false),
      });
  }

  onSelectContract(row: ContractSearchItem): void {
    this.selectedContract.set(row);
    this.bookmarkItems.set([]);
    this.bookmarkLoading.set(true);
    this.service.previewBookmarks(row.talent_id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => { this.bookmarkItems.set(res.Data ?? []); this.bookmarkLoading.set(false); },
        error: () => this.bookmarkLoading.set(false),
      });
  }

  onClearContract(): void {
    this.selectedContract.set(null);
    this.bookmarkItems.set([]);
    this.onlyFilled.set(false);
    if (this.activeCategory() === CAT_FARE || this.activeCategory() === CAT_RAW) this.activeCategory.set('全部');
  }

  onCopyTag(name: string): void {
    const tag = `{{${name}}}`;
    navigator.clipboard?.writeText(tag).then(
      () => this.messageService.successBubble(`已複製 ${tag}`),
      () => this.messageService.warnBubble('瀏覽器不允許複製，請手動選取'),
    );
  }

  /** 值是否為單一勾選符號（■/□），用於特別樣式 */
  isCheckValue(v: string | null): boolean {
    return v === '■' || v === '□';
  }

  /** 表格內容「欄名：值」逐行拆開 */
  tableCells(v: string | null): TableCell[] {
    if (!v) return [];
    return v.split('\n').filter(l => !!l).map(line => {
      const idx = line.indexOf('：');
      return idx < 0 ? { name: line, value: '' } : { name: line.slice(0, idx), value: line.slice(idx + 1) };
    });
  }

  categoryHint(key: string): string | undefined {
    return this.categories.find(c => c.key === key)?.hint;
  }
}
