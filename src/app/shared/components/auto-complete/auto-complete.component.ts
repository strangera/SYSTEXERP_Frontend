import { CommonModule } from '@angular/common'; // 使用 CommonModule
import { AfterViewInit, ChangeDetectionStrategy, Component, effect, inject, input, Input, OnInit, output, signal, ViewChild } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { EnterToTabDirective } from '@shared/directive/enter-to-tab.directive';
import { FieldStateDirective } from '@shared/directive/field-state.directive';
import { AutoComplete, AutoCompleteCompleteEvent, AutoCompleteModule, AutoCompleteSelectEvent } from 'primeng/autocomplete';
@Component({
  selector: 'app-auto-complete',
  standalone: true,
  imports: [
    CommonModule,
    AutoCompleteModule,
    FormsModule,
    ReactiveFormsModule,
    EnterToTabDirective,
  ],
  templateUrl: './auto-complete.component.html',
  styleUrls: ['./auto-complete.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [FieldStateDirective],
})
export class AutoCompleteComponent implements OnInit, AfterViewInit {
  protected readonly fieldState = inject(FieldStateDirective, { self: true });

  @ViewChild(AutoComplete) private autoComplete?: AutoComplete;
  @Input() label = '';
  @Input() controlName = '';
  control = input.required<FormControl>();
  submitted = input<boolean>(false);
  optionLabel = input<string | undefined>(undefined);
  optionValue = input<string | undefined>(undefined);
  showClear = input<boolean>(true);
  forceSelection = input<boolean>(false);
  autofocus = input<boolean>(true);
  optionSelected = output<AutoCompleteSelectEvent>();
  valueChange = output<any>();
  // 這是實際的選項列表，由 effect 根據 options 更新
  private _options = signal<any[]>([]);
  // 這是使用者傳入的原始 options
  options = input<any[] | null>([]);
  // 用於顯示在 PrimeNG AutoComplete 中的過濾後選項
  filteredOptions = signal<any[]>([]);
  loading = signal<boolean>(false);
  // 如果設為 false，我們將透過邏輯避免它自動匹配
  autoHighlight = input<boolean>(true);

  // 使用 effect 來處理 options 變化時的副作用 (更新 _options 和 loading 狀態)
  constructor() {
    // 使用 effect 處理 options 變化時的副作用 (更新 _options 和 loading 狀態)
    effect(() => {
      const value = this.options();
      if (value !== null) {
        // 當 options 收到資料時，停止載入
        this.loading.set(false);
        this._options.set(value);
        this.filteredOptions.set(value); // 當 API 資料回來時，預設把過濾後的清單先填滿
      } else {
        // 當 options 收到 null 時，表示開始載入
        this.loading.set(true);
        this._options.set([]); // 清空選項
        // 【修正點 2】: 確保在載入時，過濾選項也是空陣列
        this.filteredOptions.set([]);
      }
    }, { allowSignalWrites: true });
  }
  ngOnInit(): void {
    this.fieldState.initControl(this.control(), this.controlName, this.label);
    this.control().valueChanges.subscribe(value => {
      this.valueChange.emit(value);
    })
  }
  ngAfterViewInit(): void {
    this.patchImeComposition();
  }
  /**
   * 修正中文輸入法(IME)組字中輸入，自動帶入後會多出最後一碼的問題。
   * PrimeNG 在每次 input 都會 updateModel(輸入文字)，若剛好等於某選項的 optionValue，
   * 會立刻把 input 改寫成 label；但此時 IME 尚未 commit，commit 時又把最後一碼補在 label 後面
   * (例："000011- 小騎士_續約測試" + "1")。
   * 處理方式：組字中只觸發搜尋、不回寫 model，等 compositionend 再以最終文字更新。
   */
  private patchImeComposition(): void {
    const ac = this.autoComplete;
    if (!ac?.inputEL) return;
    const originalOnInput = ac.onInput.bind(ac);
    ac.onInput = (event: InputEvent): void => {
      const target = event.target as HTMLInputElement;
      if (event.isComposing) {
        // 借用 forceSelection=true 讓 PrimeNG 略過 updateModel，只做搜尋
        const forceSelection = ac.forceSelection;
        ac.forceSelection = true;
        try {
          originalOnInput(event);
        } finally {
          ac.forceSelection = forceSelection;
        }
        return;
      }
      // Firefox 在 compositionend 之後還會再送一次 input，此時內容已是帶入後的 label，略過避免覆蓋 model
      if (target.value === ac.inputValue() && ac.hasSelectedOption()) return;
      originalOnInput(event);
    };
    ac.inputEL.nativeElement.addEventListener('compositionend', (event: CompositionEvent) => originalOnInput(event));
  }
  /**
   * 根據使用者輸入的文字過濾選項。
   * @param event PrimeNG AutoCompleteCompleteEvent 包含使用者輸入的查詢字串。
   */
  filterOptions(event: AutoCompleteCompleteEvent): void {
    const query = event.query; // 保持原始輸入，不要急著 toLowerCase
    if (!query && query !== '') return;

    const availableOptions = this._options();

    if (this.loading() || availableOptions.length === 0) {
      this.filteredOptions.set([]);
      return;
    }

    const labelKey = this.optionLabel() || 'name';
    const valueKey = this.optionValue();

    const filtered = availableOptions.filter(option => {
      const textToMatch = String(option[labelKey]).toLowerCase();
      const queryLower = query.toLowerCase();
      return textToMatch.includes(queryLower);
    });

    // 如果使用者關閉了自動功能，且目前的輸入完全等於某個選項
    // 有時候 PrimeNG 會強制選中，我們確保 filteredOptions 不會只有「精確唯一」的一個
    this.filteredOptions.set(filtered);
    this.tryRefreshVirtualScroll();
  }
  /**
   * 嘗試刷新 PrimeNG 內部虛擬滾動。
   * 這是解決虛擬滾動計算錯誤、出現空白空間的常見方法。
   */
  private tryRefreshVirtualScroll(): void {
    // 使用 setTimeout 確保在 DOM 更新完成後再調用刷新方法
    setTimeout(() => {
      // 檢查 autoComplete 元件是否存在，且其內部 Scroller 實例是否存在
      if (this.autoComplete?.scroller) {
        // 調用 PrimeNG Scroller 的 API 來刷新滾動器的內部狀態
        this.autoComplete.scroller.scrollToIndex(0, 'auto');
      }
    }, 0);
  }
  handleOptionSelected(event: AutoCompleteSelectEvent): void {
    this.optionSelected.emit(event);
  }
}
