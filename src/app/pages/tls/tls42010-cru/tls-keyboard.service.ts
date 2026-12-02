import { Injectable } from "@angular/core";
import { KeyItem } from "./tls42010.mapper";

@Injectable({ providedIn: 'root' })
export class TlsKeyboardService {

  /** 最大頁數：按鍵代碼的列號只有 2 碼（最多 99 列） */
  maxPages(yCount: number): number {
    return Math.floor(99 / yCount);
  }

  /** 按鍵代碼：欄 2 碼＋絕對列 2 碼（例 0106） */
  private toCode(x: number, y: number): string {
    return `${x.toString().padStart(2, '0')}${y.toString().padStart(2, '0')}`;
  }

  /** 絕對列換算到第 pageIndex 頁的同一相對列 */
  private toPageY(y: number, pageIndex: number, yCount: number): number {
    return ((y - 1) % yCount) + 1 + pageIndex * yCount;
  }

  // 搬移 buildGrid 邏輯
  buildGrid(pageIndex: number, xCount: number, yCount: number): KeyItem[] {
    const grid: KeyItem[] = [];
    const offsetY = pageIndex * yCount;
    for (let y = 1; y <= yCount; y++) {
      for (let x = 1; x <= xCount; x++) {
        grid.push({
          code: this.toCode(x, y + offsetY),
          x,
          y: y + offsetY,
          mergeRight: 0,
          mergeDown: 0,
          isHidden: false,
          gridStyle: {},
          buttonStyle: {}
        });
      }
    }
    return grid;
  }

  // 搬移隱藏邏輯 (calculateIsHidden)
  public calculateIsHidden(key: KeyItem, page: KeyItem[]): boolean {
    for (const k of page) {
      if (k === key) continue;

      const mRight = k.mergeRight || 0;
      const mDown = k.mergeDown || 0;

      // 如果自己的座標落在別人的合併範圍內 (排除自己是起點的情況)
      if (key.x >= k.x && key.x <= k.x + mRight &&
        key.y >= k.y && key.y <= k.y + mDown) {
        return true;
      }
    }
    return false;
  }

  getNextMergeValue(key: KeyItem, type: 'mergeRight' | 'mergeDown', xCount: number, yCount: number): number {
    const keyX = parseInt(key.code.substring(0, 2));
    const keyY = parseInt(key.code.substring(2, 4));

    if (type === 'mergeRight') {
      if (keyX >= xCount) return 0;
      const current = key.mergeRight || 0;
      const max = xCount - keyX;
      return current >= max ? 0 : current + 1;
    } else {
      const currentPageY = (keyY - 1) % yCount + 1;
      if (currentPageY >= yCount) return 0;
      const current = key.mergeDown || 0;
      const max = yCount - currentPageY;
      return current >= max ? 0 : current + 1;
    }
  }

  /**
   * 找出是哪個「主按鈕」覆蓋了目標座標 (targetX, targetY)
   */
  public findMasterKey(targetX: number, targetY: number, pageKeys: KeyItem[]): KeyItem | undefined {
    return pageKeys.find(k => {
      // 只有「沒被別人隱藏」的按鈕才能當 Master
      if (this.calculateIsHidden(k, pageKeys)) return false;

      const mRight = k.mergeRight || 0;
      const mDown = k.mergeDown || 0;

      // 判定目標點是否在該按鈕的矩形範圍內
      return (
        targetX >= k.x && targetX <= k.x + mRight &&
        targetY >= k.y && targetY <= k.y + mDown
      );
    });
  }

  /**
 * 重新計算所有頁面的按鍵座標與 code (當有頁面被刪除、遞補時調用)
 * @param pages 當前剩餘的所有頁面矩陣
 * @param xCount 每頁橫向數量 (8)
 * @param yCount 每頁縱向數量 (5)
 */
  public reindexPages(pages: KeyItem[][], xCount: number, yCount: number): void {
    pages.forEach((page, pageIndex) => {
      page.forEach(key => {
        // 1. 根據原本在該頁的相對位置，推算出新的絕對 y 軸
        const newY = this.toPageY(key.y, pageIndex, yCount);

        // 2. 重新產生 4 碼的絕對 ScanCode (例如: 0106)
        const newCode = this.toCode(key.x, newY);

        // 3. 賦值更新
        key.y = newY;
        key.code = newCode;
        key.KB_ScanCode = newCode; // 同步更新後端對應欄位
      });
    });
  }

  /**
   * 把來源頁所有按鍵複製成第 targetIndex 頁（同一鍵盤）：代碼依新頁重算，設定與合併照抄，不帶 ID、不共用參照
   */
  public copyPage(sourceKeys: KeyItem[], targetIndex: number, yCount: number): KeyItem[] {
    return sourceKeys.map(src => {
      const y = this.toPageY(src.y, targetIndex, yCount);
      const code = this.toCode(src.x, y);
      const copied: KeyItem = {
        ...src,
        ID: undefined,
        y,
        code,
        KB_ScanCode: code,
        gridStyle: { ...src.gridStyle },
        buttonStyle: { ...src.buttonStyle },
      };
      // KB_Merge 是主鍵代碼時換成新頁的；存檔前 onSubmit 也會依 mergeRight/mergeDown 重算
      if (/^\d{4}$/.test(src.KB_Merge ?? '')) {
        const mx = Number(src.KB_Merge!.substring(0, 2));
        const my = Number(src.KB_Merge!.substring(2, 4));
        copied.KB_Merge = this.toCode(mx, this.toPageY(my, targetIndex, yCount));
      }
      // 來源有設定就標成已設定，避免存檔時 mapper 只看部分欄位而把啟用／粗斜底線／參數洗回預設
      if (this.hasKeyConfig(src)) copied.__isCopied = true;
      return copied;
    });
  }

  /** 按鍵任一設定欄位不是預設值 */
  private hasKeyConfig(k: KeyItem): boolean {
    return !!(
      k.__isCopied ||
      k.KB_Func || k.KB_Arg1 || k.KB_Arg2 || k.KB_Arg3 ||
      k.KB_Display1 || k.KB_Display2 ||
      (k.KB_Switch && k.KB_Switch !== 'Y') ||
      (k.KB_Color && k.KB_Color !== 'RGB:255,255,255') ||
      (k.KB_FontColor && k.KB_FontColor !== 'RGB:0,0,0') ||
      (k.KB_Style && k.KB_Style !== '1') ||
      (k.KB_Font && k.KB_Font !== 'Microsoft JhengHei') ||
      (k.KB_Size && k.KB_Size !== 12) ||
      (k.KB_Fonttyped && k.KB_Fonttyped !== 'NNN')
    );
  }
}
