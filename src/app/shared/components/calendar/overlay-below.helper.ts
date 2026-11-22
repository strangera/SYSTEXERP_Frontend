import { Calendar } from 'primeng/calendar';

// 日期彈窗固定向下展開的共用邏輯（calendar 元件、表格日期儲存格共用）。
// 每個元件各持一個實例：onShow 呼叫 show()，onClose / 銷毀時呼叫 restore()。
export class OverlayBelowHelper {
  // 臨時補 padding-bottom 的紀錄（補在哪個元素、原值、補完的最終值）
  private paddedEl?: HTMLElement;
  private paddedOrigin = '';
  private paddedValue = '';

  // 彈窗固定在輸入欄正下方。
  // PrimeNG absolutePosition：輸入欄底 + 彈窗高 > 視窗高 時會翻到輸入欄上方（蓋住欄位）。
  // 作法：onShow（PrimeNG 已 appendTo body 並第一次定位後）若下方放不下，捲動捲動容器把輸入欄往上推，
  // 捲不夠就臨時補 padding-bottom，再呼叫 alignOverlay() 重定位，此時放得下 → 向下展開。
  show(pCalendar: Calendar | undefined) {
    const overlay = pCalendar?.overlay;
    const input: HTMLElement | undefined = pCalendar?.inputfieldViewChild?.nativeElement;
    if (!overlay || !input) return;

    this.restore();
    const rect = input.getBoundingClientRect();
    const viewportH = document.documentElement.clientHeight;
    const delta = Math.ceil(rect.bottom + overlay.offsetHeight - viewportH) + 2;
    if (delta <= 0) return;

    const scroller = this.findScroller(input);
    const scrollerTop = scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top;
    // 輸入欄最多推到捲動容器上緣，避免被推出可視區
    const wanted = Math.min(delta, Math.max(0, rect.top - scrollerTop));
    const maxScroll = scroller.scrollHeight - scroller.clientHeight;
    const available = Math.max(0, maxScroll - scroller.scrollTop);
    if (wanted > available) {
      // 頁面本身（html）捲動時，補在 body；否則補在捲動容器
      const padTarget = scroller === document.scrollingElement ? document.body : scroller;
      this.paddedEl = padTarget;
      this.paddedOrigin = padTarget.style.paddingBottom;
      const current = parseFloat(getComputedStyle(padTarget).paddingBottom) || 0;
      padTarget.style.paddingBottom = `${current + (wanted - available)}px`;
      // 讀回瀏覽器正規化後的字串，供還原時比對
      this.paddedValue = padTarget.style.paddingBottom;
    }
    scroller.scrollTo({ top: scroller.scrollTop + wanted, behavior: 'instant' });
    pCalendar?.alignOverlay();
  }

  restore() {
    if (this.paddedEl) {
      // 只在 padding 仍是自己補的值時才還原，避免蓋掉其他實例後來改的值
      if (this.paddedEl.style.paddingBottom === this.paddedValue) {
        this.paddedEl.style.paddingBottom = this.paddedOrigin;
      }
      this.paddedEl = undefined;
      this.paddedOrigin = '';
      this.paddedValue = '';
    }
  }

  // 找輸入欄實際的捲動容器：最近一個 overflow-y 為 auto/scroll 且內容溢出的祖先；找不到用頁面本身
  private findScroller(el: HTMLElement): HTMLElement {
    let node = el.parentElement;
    while (node && node !== document.body && node !== document.documentElement) {
      const oy = getComputedStyle(node).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight) return node;
      node = node.parentElement;
    }
    return (document.scrollingElement as HTMLElement) ?? document.documentElement;
  }
}
