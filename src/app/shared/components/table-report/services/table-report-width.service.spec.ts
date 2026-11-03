import { ReportColumn } from '../table-report.model';
import { ColumnWidthInfo, TableReportWidthService } from './table-report-width.service';

interface Row {
  text: string;
}

describe('TableReportWidthService.calculateColumnWidths', () => {
  const service = new TableReportWidthService();

  function calc(texts: string[], col: Partial<ReportColumn> = {}): ColumnWidthInfo {
    const column: ReportColumn = { field: 'text', header: '欄位', ...col };
    const data: Row[] = texts.map((text) => ({ text }));
    return service.calculateColumnWidths([column], data, data.length, false, new Set())['text'];
  }

  it('純中文：每字 12px + 24px 邊距', () => {
    expect(calc(['中文字元五'])).toEqual({ px: '84px', truncated: false });
  });

  it('純數字：每字 7px + 24px 邊距', () => {
    expect(calc(['1234567890'])).toEqual({ px: '94px', truncated: false });
  });

  it('中英混合：中文 12px、其他 7px', () => {
    expect(calc(['ABC中文'])).toEqual({ px: '69px', truncated: false });
  });

  it('取已載入資料中最長的一筆', () => {
    expect(calc(['短', '中文字元五', '12'])).toEqual({ px: '84px', truncated: false });
  });

  it('估算值低於預設最小寬度時以 55px 為準', () => {
    expect(calc(['1'])).toEqual({ px: '55px', truncated: false });
  });

  it('剛好 240px 不截斷；超過 240px 封頂並回傳截斷旗標', () => {
    expect(calc(['字'.repeat(18)])).toEqual({ px: '240px', truncated: false });
    expect(calc(['字'.repeat(20)])).toEqual({ px: '240px', truncated: true });
  });

  it('頁面 width 大於估算值時以 width 為準', () => {
    expect(calc(['中文'], { width: '120px' })).toEqual({ px: '120px', truncated: false });
  });

  it('頁面 width 大於 240px 時仍照 width 顯示', () => {
    expect(calc(['中文'], { width: '300px' })).toEqual({ px: '300px', truncated: false });
  });

  it('maxWidth 小於 240px 時以 maxWidth 為準並標示截斷', () => {
    expect(calc(['字'.repeat(20)], { maxWidth: '100px' })).toEqual({ px: '100px', truncated: true });
  });

  it('maxWidth 大於 240px 時仍封頂 240px', () => {
    expect(calc(['字'.repeat(40)], { maxWidth: '500px' })).toEqual({ px: '240px', truncated: true });
  });

  it('html 欄位以去除標籤後的純文字估算', () => {
    expect(calc(['<b>中文字元五</b>'], { type: 'html' })).toEqual({ px: '84px', truncated: false });
  });
});

describe('TableReportWidthService.mergeGrowOnly', () => {
  const service = new TableReportWidthService();

  it('載入更多後欄寬只增不減', () => {
    const merged = service.mergeGrowOnly(
      { a: { px: '120px', truncated: false }, b: { px: '90px', truncated: false } },
      { a: { px: '80px', truncated: false }, b: { px: '150px', truncated: false } }
    );
    expect(merged['a'].px).toBe('120px');
    expect(merged['b'].px).toBe('150px');
  });

  it('截斷旗標一旦成立就保留', () => {
    const merged = service.mergeGrowOnly(
      { a: { px: '240px', truncated: true } },
      { a: { px: '100px', truncated: false } }
    );
    expect(merged['a']).toEqual({ px: '240px', truncated: true });
  });

  it('新資料沒有的欄位保留原寬度、新欄位直接加入', () => {
    const merged = service.mergeGrowOnly(
      { a: { px: '120px', truncated: false } },
      { c: { px: '70px', truncated: false } }
    );
    expect(merged['a'].px).toBe('120px');
    expect(merged['c'].px).toBe('70px');
  });
});

describe('TableReportWidthService.getColumnWidthStyle', () => {
  const service = new TableReportWidthService();
  const col = (extra: Partial<ReportColumn> = {}): ReportColumn => ({ field: 'f', header: '欄', ...extra });

  it('一般欄：minWidth=估算值，width/maxWidth 為 null', () => {
    expect(service.getColumnWidthStyle(col(), { px: '84px', truncated: false })).toEqual({
      minWidth: '84px',
      width: null,
      maxWidth: null,
    });
  });

  it('截斷欄：minWidth/width/maxWidth 都等於上限', () => {
    expect(service.getColumnWidthStyle(col(), { px: '240px', truncated: true })).toEqual({
      minWidth: '240px',
      width: '240px',
      maxWidth: '240px',
    });
    expect(service.getColumnWidthStyle(col({ maxWidth: '150px' }), { px: '150px', truncated: true })).toEqual({
      minWidth: '150px',
      width: '150px',
      maxWidth: '150px',
    });
  });

  it('不估算的欄位（無估算結果）：width/maxWidth 為 null，minWidth 為 col.width 或 55px', () => {
    for (const type of ['button', 'image'] as const) {
      expect(service.getColumnWidthStyle(col({ type }), undefined)).toEqual({
        minWidth: '55px',
        width: null,
        maxWidth: null,
      });
      expect(service.getColumnWidthStyle(col({ type, width: '90px' }), undefined)).toEqual({
        minWidth: '90px',
        width: null,
        maxWidth: null,
      });
    }
  });

  it('col.width 大於估算值：minWidth 等於 col.width，width 為 null', () => {
    const c = col({ width: '200px' });
    const info = service.calculateColumnWidths([c], [{ f: '短' }], 1, false, new Set())['f'];
    expect(service.getColumnWidthStyle(c, info)).toEqual({ minWidth: '200px', width: null, maxWidth: null });
  });

  it('經 calculateColumnWidths 算出的截斷欄（長文字超過 240px）：三個值都等於 240px', () => {
    const c = col();
    const info = service.calculateColumnWidths([c], [{ f: '字'.repeat(20) }], 1, false, new Set())['f'];
    expect(service.getColumnWidthStyle(c, info)).toEqual({ minWidth: '240px', width: '240px', maxWidth: '240px' });
  });

  it('經 calculateColumnWidths 算出的截斷欄（col.maxWidth=150px 的長文字）：三個值都等於 150px', () => {
    const c = col({ maxWidth: '150px' });
    const info = service.calculateColumnWidths([c], [{ f: '字'.repeat(20) }], 1, false, new Set())['f'];
    expect(service.getColumnWidthStyle(c, info)).toEqual({ minWidth: '150px', width: '150px', maxWidth: '150px' });
  });

  it('自訂 template 欄位不在估算表內：width/maxWidth 為 null', () => {
    const c = col();
    const widths = service.calculateColumnWidths([c], [{ f: '很長很長很長' }], 1, false, new Set(['f']));
    expect(service.getColumnWidthStyle(c, widths['f'])).toEqual({ minWidth: '55px', width: null, maxWidth: null });
  });
});
