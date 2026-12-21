import { DestroyRef, Injectable } from '@angular/core';
import { AbstractControl } from '@angular/forms';

export interface QueryConditionItem {
  label: string;
  text: string;
}

export interface QueryConditionEntry {
  element: HTMLElement | null;
  control: () => AbstractControl | null;
  skip: () => boolean;
  items: () => QueryConditionItem[];
}

/** 查詢頁範圍的條件登記處：共用表單元件登記「label＋畫面上的中文值」，查詢時拍快照給匯出用 */
export class QueryConditionRegistry {
  private readonly entries: QueryConditionEntry[] = [];
  private scopeForm: AbstractControl | null = null;
  private readonly extraScopes: AbstractControl[] = [];
  private pending: string[] | null = null;
  snapshot: readonly string[] = [];

  register(entry: QueryConditionEntry): () => void {
    this.entries.push(entry);
    return () => {
      const index = this.entries.indexOf(entry);
      if (index >= 0) this.entries.splice(index, 1);
    };
  }

  /** 送出查詢時呼叫：先收集暫存，等查詢完成才轉成正式快照 */
  beginQuery(queryForm: AbstractControl): void {
    this.scopeForm = queryForm;
    this.pending = this.collect();
  }

  /** 查詢成功訊號（setQueryState）：有暫存就用暫存，沒有（沒走 handleSubmit 的頁面）就即時收集 */
  commitQuery(): void {
    this.snapshot = this.pending ?? this.collect();
    this.pending = null;
  }

  /** 沒呼叫 setQueryState 的頁面，以 loading 結束當作查詢完成 */
  commitPendingQuery(): void {
    if (!this.pending) return;
    this.snapshot = this.pending;
    this.pending = null;
  }

  setScope(queryForm: AbstractControl): void {
    this.scopeForm = queryForm;
  }

  /** 查詢條件分散在 queryForm 以外的表單（例如獨立的日期表單）時，把那些表單也納入匯出範圍 */
  addScope(...forms: AbstractControl[]): void {
    for (const form of forms) {
      if (!this.extraScopes.includes(form.root)) this.extraScopes.push(form.root);
    }
  }

  collect(): string[] {
    const texts: string[] = [];
    try {
      const visible = this.entries
        .filter(e => (!e.element || e.element.isConnected) && !e.skip() && this.inScope(e.control()))
        .sort(compareDomOrder);
      for (const entry of visible) {
        try {
          for (const item of entry.items()) {
            const label = item.label.trim().replace(/[:：]\s*$/, '');
            const text = item.text.trim();
            const line = `${label}：${text}`;
            if (label && text && !text.includes('[object Object]') && !texts.includes(line)) texts.push(line);
          }
        } catch {
          // 單一欄位轉換失敗只略過該欄位，不能影響查詢
        }
      }
    } catch {
      return [];
    }
    return texts;
  }

  // 有查詢表單時，只收屬於該表單或獨立的 control，避免 dialog 等其他表單的欄位被印出
  private inScope(control: AbstractControl | null): boolean {
    if (!this.scopeForm || !control) return true;
    return control.root === this.scopeForm.root || control.root === control || this.extraScopes.includes(control.root);
  }
}

function compareDomOrder(a: QueryConditionEntry, b: QueryConditionEntry): number {
  if (!a.element || !b.element || a.element === b.element) return 0;
  const position = a.element.compareDocumentPosition(b.element);
  if (position & Node.DOCUMENT_POSITION_DISCONNECTED) return 0;
  return position & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

/** 目前作用中的查詢頁登記處（BasicQueryPageComponent 建立時啟用、銷毀時撤銷） */
@Injectable({ providedIn: 'root' })
export class QueryConditionContext {
  private readonly stack: QueryConditionRegistry[] = [];

  get current(): QueryConditionRegistry | null {
    return this.stack[this.stack.length - 1] ?? null;
  }

  activate(registry: QueryConditionRegistry): void {
    this.stack.push(registry);
  }

  deactivate(registry: QueryConditionRegistry): void {
    const index = this.stack.lastIndexOf(registry);
    if (index >= 0) this.stack.splice(index, 1);
  }

  /** 元件初始化時登記到目前查詢頁；元件銷毀（例如 *ngIf 切掉）時自動撤銷 */
  register(entry: QueryConditionEntry, destroyRef: DestroyRef): void {
    const registry = this.current;
    if (!registry) return;
    destroyRef.onDestroy(registry.register(entry));
  }
}
