import { Injectable } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';
@Injectable({ providedIn: 'root' })
export class QueryStateService {
  private readonly queryStates = new Map<string, BehaviorSubject<any>>();
  // 每次 setQueryState 後發出 key（查詢頁成功後都會呼叫，供查詢條件快照當作「查詢成功」訊號）
  readonly stateSet$ = new Subject<string>();
  // 設置查詢條件
  setQueryState(key: string, value: any) {
    if (!this.queryStates.has(key)) {
      this.queryStates.set(key, new BehaviorSubject<any>(null));
    }
    this.queryStates.get(key)?.next(value);
    this.stateSet$.next(key);
  }
  // 獲取查詢條件 (直接回傳值)
  getQueryStateValue(key: string | undefined): any | undefined {
    if (!key) return undefined;
    // 如果 key 不存在，返回 undefined
    if (!this.queryStates.has(key)) {
      return undefined;
    }
    // 返回 BehaviorSubject 的當前值
    return this.queryStates.get(key)?.value;
  }
  // 獲取查詢條件 (回傳 BehaviorSubject)
  getQueryState(key: string | undefined): BehaviorSubject<any> | undefined {
    if (!key) return undefined;
    if (!this.queryStates.has(key)) {
      this.queryStates.set(key, new BehaviorSubject<any>(null));
    }
    return this.queryStates.get(key);
  }
  // 清除特定查詢條件
  clearQueryState(key: string) { this.queryStates.get(key)?.next(null); }
  // 清除所有查詢條件
  clearAllQueryStates() {
    for (const [, subject] of this.queryStates) {
      subject.next(null);
    }
  }
}
