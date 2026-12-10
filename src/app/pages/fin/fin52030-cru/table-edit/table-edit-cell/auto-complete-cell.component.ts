import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Input, OnChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AutoCompleteCompleteEvent, AutoCompleteModule, AutoCompleteSelectEvent } from 'primeng/autocomplete';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { TooltipModule } from 'primeng/tooltip';
import { CellInput } from './table-edit-cell.model';

type CellOption = Record<string, unknown>;

/**
 * 可直接輸入的下拉：輸入代號或名稱（任一片段）即時過濾，離開時自動對應成選項的 value。
 * 平常顯示 optionLabel（如「1101 - 庫存現金」），資料只存 optionValue。
 */
@Component({
  selector: 'app-auto-complete-cell',
  host: { 'table-edit-id': 'FIN52030-CRU' },
  template: `
<p-iconField iconPosition="right">
  <p-autoComplete
    class="flex w-full"
    styleClass="w-full"
    inputStyleClass="w-full"
    appendTo="body"
    [ngModel]="model"
    (ngModelChange)="model = $event"
    [ngModelOptions]="{ standalone: true }"
    [suggestions]="suggestions"
    [optionLabel]="labelKey"
    [dropdown]="true"
    [forceSelection]="false"
    [autoOptionFocus]="true"
    [delay]="150"
    [virtualScroll]="suggestions.length > 7"
    [virtualScrollItemSize]="37"
    scrollHeight="250px"
    [placeholder]="isDisabled() ? '' : '請輸入' + cellInput.col.header"
    [disabled]="isDisabled()"
    [variant]="cellInput.rowData._isAutoInsertCandidate ? 'filled' : 'outlined'"
    [class.ng-invalid]="!!cellInput.rowData._validationErrors?.[cellInput.col.field]"
    [class.ng-dirty]="!!cellInput.rowData._validationErrors?.[cellInput.col.field]"
    [style]="{ width: cellInput.col.width, 'min-width': '-webkit-fill-available' }"
    (completeMethod)="search($event)"
    (onSelect)="select($event)"
    (onFocus)="editing = true"
    (onBlur)="blur()"
    (keydown.enter)="$event.preventDefault()" />

  @if (cellInput.rowData._validationErrors?.[cellInput.col.field]) {
    <p-inputIcon styleClass="pi pi-exclamation-circle text-red-500"
                 [pTooltip]="cellInput.rowData._validationErrors?.[cellInput.col.field]"
                 tooltipPosition="bottom" />
  }
</p-iconField>
`,
  styles: [`
    /* 外觀比照其他下拉：▼ 放在輸入框內、無底色 */
    :host ::ng-deep .p-autocomplete { position: relative; width: 100%; }
    :host ::ng-deep .p-autocomplete .p-autocomplete-input {
      border-radius: var(--border-radius) !important;
      padding-right: 2.5rem;
    }
    :host ::ng-deep .p-autocomplete .p-autocomplete-dropdown {
      position: absolute;
      top: 0;
      right: 0;
      height: 100%;
      width: 2.5rem;
      background: transparent !important;
      border: 0 none !important;
      box-shadow: none !important;
      color: var(--text-color-secondary) !important;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [FormsModule, AutoCompleteModule, IconFieldModule, InputIconModule, TooltipModule],
})
export class AutoCompleteCellComponent implements OnChanges {
  @Input({ required: true }) cellInput!: CellInput;

  /** 選到的選項物件，或使用者正在輸入的文字 */
  public model: CellOption | string | null = null;
  public suggestions: CellOption[] = [];
  public editing = false;

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);

  // 中文輸入法選字時按的 Enter 只是確認文字，不可被 p-autoComplete 當成「選取第一筆」。
  // 用 capture 在事件到達 input 前攔下（PrimeNG 只看 event.code === 'Enter'，不檢查 isComposing）。
  private readonly blockImeEnter = (e: KeyboardEvent): void => {
    if (e.isComposing || e.keyCode === 229) e.stopPropagation();
  };
  private readonly imeGuard = (() => {
    this.host.addEventListener('keydown', this.blockImeEnter, true);
    this.destroyRef.onDestroy(() => this.host.removeEventListener('keydown', this.blockImeEnter, true));
  })();

  get labelKey(): string { return this.cellInput.col.optionLabel ?? 'label'; }
  private get valueKey(): string { return this.cellInput.col.optionValue ?? 'value'; }

  ngOnChanges(): void {
    // 非輸入中才依資料同步顯示（選項晚到、外部改值都能正確顯示名稱）
    if (!this.editing) this.model = this.findByValue(this.cellInput.rowData[this.cellInput.col.field]);
  }

  isDisabled(): boolean {
    const col = this.cellInput.col;
    return !!col.disabled?.(this.cellInput.rowData[col.field], this.cellInput.index, this.cellInput.rowData) || this.cellInput.disabled;
  }

  search(event: AutoCompleteCompleteEvent): void {
    const q = this.normalize(event.query);
    const options = this.options();
    this.suggestions = q ? options.filter(o => this.normalize(String(o[this.labelKey] ?? '')).includes(q)) : [...options];
  }

  select(event: AutoCompleteSelectEvent): void {
    const option = event.value as CellOption;
    this.model = option;
    this.commit(option[this.valueKey] ?? null);
  }

  blur(): void {
    this.editing = false;
    if (typeof this.model === 'string') {
      // 手打未從清單點選：代號完全相符 > 名稱完全相符 > 過濾後只剩一筆
      const text = this.model.trim();
      const q = this.normalize(text);
      const options = this.options();
      const hit = !q ? undefined
        : options.find(o => String(o[this.valueKey]) === text)
        ?? options.find(o => this.normalize(String(o[this.labelKey] ?? '')) === q)
        ?? (() => {
          const matched = options.filter(o => this.normalize(String(o[this.labelKey] ?? '')).includes(q));
          return matched.length === 1 ? matched[0] : undefined;
        })();
      this.model = hit ?? null;
      this.commit(hit?.[this.valueKey] ?? null);
    }
  }

  private commit(value: unknown): void {
    const { rowData, col, index } = this.cellInput;
    if (rowData[col.field] === value) return;
    this.cellInput.onValueChange(rowData, value, col, index);
  }

  private findByValue(value: unknown): CellOption | null {
    if (value === null || value === undefined || value === '') return null;
    const option = this.options().find(o => String(o[this.valueKey]) === String(value));
    // 選項尚未載入時先顯示原值
    return option ?? { [this.labelKey]: String(value), [this.valueKey]: value };
  }

  private options(): CellOption[] {
    const { col, rowData } = this.cellInput;
    return (typeof col.options === 'function' ? col.options(rowData) : col.options) ?? [];
  }

  /** 忽略大小寫與空白，讓「庫存現金-其他收入」「110102」都能比對到「110102 - 庫存現金-其他收入」 */
  private normalize(text: string): string {
    return (text ?? '').replace(/\s+/g, '').toLowerCase();
  }
}
