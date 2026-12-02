import { CRUDStatus } from '@shared/models/system/CRUDstatus';
import { KeyItem, Tls42010Mapper } from './tls42010.mapper';

describe('Tls42010Mapper.toBackend', () => {
  const frm = { ECR_KBType: '1', USR_Level: '23' };
  const rowData = { ID: 5, USR_Level: '23' };
  const posInfo = { width: 100, height: 60 };

  const DEFAULTS = {
    KB_Func: '', KB_Arg1: '', KB_Arg2: '', KB_Arg3: '', KB_Display1: '', KB_Display2: '',
    KB_Font: 'Microsoft JhengHei', KB_Size: 12, KB_Fonttyped: 'NNN', KB_Style: '1', KB_Switch: 'Y',
    KB_Color: 'RGB:255,255,255', KB_FontColor: 'RGB:0,0,0',
  };

  /** 從表單預設值建一個鍵（等同畫面上沒動過的空白鍵） */
  function defaultKey(extra: Partial<KeyItem> = {}): KeyItem {
    return { code: '0101', x: 1, y: 1, ...DEFAULTS, ...extra };
  }

  function toBackend(k: KeyItem) {
    return Tls42010Mapper.toBackend(k, 1, frm, CRUDStatus.Edit, rowData, posInfo, [k]);
  }

  it('只改是否啟用（KB_Switch=N）時保留 N', () => {
    expect(toBackend(defaultKey({ KB_Switch: 'N' }))).toEqual(jasmine.objectContaining({ ...DEFAULTS, KB_Switch: 'N' }));
  });

  it('只改粗斜底線（KB_Fonttyped=YNN）時保留 YNN', () => {
    expect(toBackend(defaultKey({ KB_Fonttyped: 'YNN' }))).toEqual(jasmine.objectContaining({ ...DEFAULTS, KB_Fonttyped: 'YNN' }));
  });

  it('只填參數 1~3 時保留原值', () => {
    const args = { KB_Arg1: 'A1', KB_Arg2: 'A2', KB_Arg3: 'A3' };
    expect(toBackend(defaultKey(args))).toEqual(jasmine.objectContaining({ ...DEFAULTS, ...args }));
  });

  it('全預設的鍵輸出全預設值', () => {
    expect(toBackend(defaultKey())).toEqual(jasmine.objectContaining(DEFAULTS));
  });

  it('設定欄位全空的鍵補成預設值', () => {
    expect(toBackend({ code: '0101', x: 1, y: 1 })).toEqual(jasmine.objectContaining(DEFAULTS));
  });

  it('一般有設定的鍵輸出全部原值', () => {
    const configured = {
      KB_Func: 'PLU', KB_Arg1: 'A1', KB_Arg2: 'A2', KB_Arg3: 'A3', KB_Display1: '咖啡', KB_Display2: '大杯',
      KB_Font: 'Arial', KB_Size: 14, KB_Fonttyped: 'YNY', KB_Style: '2', KB_Switch: 'N',
      KB_Color: 'RGB:255,0,0', KB_FontColor: 'RGB:0,0,255',
    };
    expect(toBackend(defaultKey(configured))).toEqual(jasmine.objectContaining({
      ...configured, ID: 0, MID: 5, KB_ScanCode: '0101', KB_Merge: '0101', KB_KeyPage: 1, KB_Width: 100, KB_Height: 60,
    }));
  });
});
