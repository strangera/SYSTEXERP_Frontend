import { TlsKeyboardService } from './tls-keyboard.service';

describe('TlsKeyboardService', () => {
  const service = new TlsKeyboardService();

  describe('maxPages', () => {
    it('yCount=5 時最多 19 頁', () => {
      expect(service.maxPages(5)).toBe(19);
    });

    it('yCount=4 時最多 24 頁', () => {
      expect(service.maxPages(4)).toBe(24);
    });

    it('最後一頁的列號不超過 2 碼', () => {
      const lastPage = service.buildGrid(service.maxPages(5) - 1, 8, 5);
      expect(lastPage[0].code).toBe('0191');
      expect(lastPage[lastPage.length - 1].code).toBe('0895');
    });
  });

  describe('copyPage', () => {
    const xCount = 8;
    const yCount = 5;

    /** 第 2 頁（index 1）：0106 往右併 1、往下併 1，蓋住 0206／0107／0207 */
    function buildSourcePage() {
      const page = service.buildGrid(1, xCount, yCount);
      const master = page.find(k => k.code === '0106')!;
      Object.assign(master, {
        ID: 123, MID: 9, KB_ScanCode: '0106', KB_Func: 'PLU', KB_Arg1: 'A1', KB_Display1: '咖啡',
        KB_Display2: '大杯', KB_Switch: 'N', KB_Color: 'RGB:255,0,0', KB_FontColor: 'RGB:0,0,255',
        KB_Style: '2', KB_Font: 'Arial', KB_Size: 14, KB_Fonttyped: 'YNY',
        mergeRight: 1, mergeDown: 1, KB_Merge: '0106', __isCopied: true,
        gridStyle: { 'grid-column': 'span 2' }, buttonStyle: { color: 'red' },
      });
      ['0206', '0107', '0207'].forEach(code => {
        Object.assign(page.find(k => k.code === code)!, { ID: 200, KB_ScanCode: code, KB_Merge: '0106' });
      });
      return page;
    }

    it('代碼依目標頁重算成 4 碼（yCount=5、複製到 index 2 時第 1 欄第 1 列為 0111）', () => {
      const copied = service.copyPage(service.buildGrid(0, xCount, yCount), 2, yCount);
      expect(copied.length).toBe(40);
      expect(copied[0].code).toBe('0111');
      expect(copied[0].KB_ScanCode).toBe('0111');
      expect(copied[0].y).toBe(11);
      expect(copied[copied.length - 1].code).toBe('0815');
    });

    it('屬性與合併照抄、ID 不帶、KB_Merge 換成新頁主鍵代碼', () => {
      const copied = service.copyPage(buildSourcePage(), 3, yCount);
      const master = copied.find(k => k.code === '0116')!;
      expect(master).toEqual(jasmine.objectContaining({
        MID: 9, KB_ScanCode: '0116', KB_Func: 'PLU', KB_Arg1: 'A1', KB_Display1: '咖啡', KB_Display2: '大杯',
        KB_Switch: 'N', KB_Color: 'RGB:255,0,0', KB_FontColor: 'RGB:0,0,255', KB_Style: '2', KB_Font: 'Arial',
        KB_Size: 14, KB_Fonttyped: 'YNY', mergeRight: 1, mergeDown: 1, KB_Merge: '0116', __isCopied: true,
      }));
      expect(copied.every(k => k.ID === undefined)).toBeTrue();
      expect(['0216', '0117', '0217'].map(c => copied.find(k => k.code === c)!.KB_Merge)).toEqual(['0116', '0116', '0116']);
    });

    it('來源鍵有設定（非預設值）時，新鍵也標成已設定', () => {
      const source = service.buildGrid(0, xCount, yCount);
      Object.assign(source[0], { KB_Switch: 'N', KB_Fonttyped: 'YNN' });
      Object.assign(source[1], { KB_Display1: 'A' });
      const copied = service.copyPage(source, 1, yCount);
      expect(copied[0].__isCopied).toBeTrue();
      expect(copied[1].__isCopied).toBeTrue();
      expect(copied[2].__isCopied).toBeFalsy();
    });

    it('改新頁不影響來源頁', () => {
      const source = buildSourcePage();
      const copied = service.copyPage(source, 2, yCount);
      copied[0].KB_Display1 = '改了';
      copied[0].mergeRight = 3;
      copied[0].buttonStyle.color = 'blue';
      expect(source[0].KB_Display1).toBe('咖啡');
      expect(source[0].mergeRight).toBe(1);
      expect(source[0].buttonStyle.color).toBe('red');
      expect(copied.some(k => source.includes(k))).toBeFalse();
    });

    it('複製到頁尾後再刪前面一頁（reindexPages），代碼仍正確', () => {
      const pages = [service.buildGrid(0, xCount, yCount), buildSourcePage(), service.buildGrid(2, xCount, yCount)];
      pages.push(service.copyPage(pages[1], pages.length, yCount));
      expect(pages[3][0].code).toBe('0116');
      pages.splice(0, 1);
      service.reindexPages(pages, yCount);
      expect(pages[2][0].code).toBe('0111');
      expect(pages[2][0].KB_ScanCode).toBe('0111');
      expect(pages[2].find(k => k.mergeRight === 1)!.code).toBe('0111');
      expect(pages[2][pages[2].length - 1].code).toBe('0815');
    });
  });
});
