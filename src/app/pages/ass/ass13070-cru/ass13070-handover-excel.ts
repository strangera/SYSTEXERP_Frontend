import * as XLSX from 'xlsx-js-style';
import { ASS13070TransferFormRow } from '../ass13070/ass13070.model';

/**
 * 移轉交接表 Excel（版面比照後端 ASS13050Service.exportExcelASS13050）
 * 後端 exportExcelASS13050 只能用單一資產編號篩選、且「原保管」取 FAASSET 現值（移轉後即變新值），
 * 無法對應多筆勾選後的移轉結果，因此改由前端以移轉前資料產生。
 */

interface CellStyle {
  font?: { bold?: boolean; sz?: number };
  alignment?: { horizontal?: 'left' | 'center' | 'right'; vertical?: 'top' | 'center'; wrapText?: boolean };
  fill?: { patternType: 'solid'; fgColor: { rgb: string } };
  border?: Record<'top' | 'bottom' | 'left' | 'right', { style: 'thin'; color: { rgb: string } }>;
  numFmt?: string;
}

const COL_COUNT = 18;
const thin = { style: 'thin' as const, color: { rgb: '000000' } };
const border = { top: thin, bottom: thin, left: thin, right: thin };

const titleStyle: CellStyle = {
  font: { bold: true, sz: 16 },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
};
const headerStyle: CellStyle = {
  font: { bold: true },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  fill: { patternType: 'solid', fgColor: { rgb: 'F3D2E0' } },
  border,
};
const detailStyle: CellStyle = { alignment: { horizontal: 'center', vertical: 'center' }, border };
const descStyle: CellStyle = { alignment: { horizontal: 'center', vertical: 'top', wrapText: true }, border };
const moneyStyle: CellStyle = { alignment: { horizontal: 'right', vertical: 'center' }, border, numFmt: '#,##0' };

/** 「代碼 / 名稱」，名稱缺時只顯示代碼 */
export const idName = (id?: string | null, name?: string | null): string =>
  id || name ? `${id ?? ''} / ${name ?? ''}` : '';

/** 下拉 label「代碼 - 名稱」轉成「代碼 / 名稱」 */
export const labelToIdName = (label: string): string => label.replace(/\s+-\s+/, ' / ');

/** 報表公司抬頭 */
export const HANDOVER_COMPANY = '南紡流通事業股份有限公司(南紡購物中心)';

/** yyyy-MM-dd → yyyy年MM月dd日 */
export const toChineseDate = (date: string): string => {
  const [y, m, d] = date.split('-');
  return y && m && d ? `${y}年${m}月${d}日` : date;
};

export function exportHandoverExcel(
  rows: ASS13070TransferFormRow[],
  headline: string,
  transferDate: string,
): void {
  const cell = (v: string | number, s: CellStyle): XLSX.CellObject =>
    ({ v, t: typeof v === 'number' ? 'n' : 's', s });
  const blankRow = (s?: CellStyle): XLSX.CellObject[] =>
    Array.from({ length: COL_COUNT }, () => (s ? cell('', s) : { v: '', t: 's' }));

  const dateText = toChineseDate(transferDate);

  // Row 0：標題
  const r0 = blankRow();
  r0[0] = cell(`${HANDOVER_COMPANY}\n資產、列管品${headline}表`, titleStyle);
  // Row 1：交接日期 / 頁數
  const r1 = blankRow();
  r1[0] = cell(`交接日期 :${dateText}`, {});
  r1[17] = cell('頁 數：1/1', {});
  // Row 2/3：雙層表頭
  const r2 = blankRow(headerStyle);
  const r3 = blankRow(headerStyle);
  const top: Record<number, string> = {
    0: '序號', 1: '項目', 5: '確定交接', 6: '原保管', 10: '新保管',
    14: '資產狀態', 15: '原始取得金額', 16: '備註', 17: '簽名',
  };
  Object.entries(top).forEach(([c, v]) => (r2[Number(c)] = cell(v, headerStyle)));
  ['財產編號', '品項', '數量', '單位'].forEach((v, i) => (r3[1 + i] = cell(v, headerStyle)));
  ['保管單位', '保管人', '使用單位', '使用人'].forEach((v, i) => {
    r3[6 + i] = cell(v, headerStyle);
    r3[10 + i] = cell(v, headerStyle);
  });

  // Row 4~：明細
  const details = rows.map((r, idx): XLSX.CellObject[] => [
    cell(idx + 1, detailStyle),
    cell(r.ASSET_ID ?? '', detailStyle),
    cell(r.GOODS_NAME ?? r.GOODS_ID ?? '', descStyle),
    cell(Number(r.QTY ?? 1), detailStyle),
    cell(r.UNIT_NAME ?? r.UNIT ?? '', detailStyle),
    cell('', detailStyle),
    cell(idName(r.ORI_ORG_ID, r.ORI_ORG_NAME), descStyle),
    cell(idName(r.ORI_EMP_ID, r.ORI_EMP_NAME), descStyle),
    cell(idName(r.ORI_USE_ORG_ID, r.ORI_USE_ORG_NAME), descStyle),
    cell(idName(r.ORI_USE_EMP_ID, r.ORI_USE_EMP_NAME), descStyle),
    cell(labelToIdName(r.NEW_HOLD_ORG_LABEL), descStyle),
    cell(labelToIdName(r.NEW_HOLD_EMP_LABEL), descStyle),
    cell(labelToIdName(r.NEW_USE_ORG_LABEL), descStyle),
    cell(labelToIdName(r.NEW_USE_EMP_LABEL), descStyle),
    cell(r.ASSET_STATUS_NAME ?? '', detailStyle),
    cell(Number(r.FIR_GET_COST ?? 0), moneyStyle),
    cell(r.NOTES ?? '', descStyle),
    cell('', detailStyle),
  ]);

  const ws = XLSX.utils.aoa_to_sheet([r0, r1, r2, r3, ...details]);
  const merge = (r1_: number, c1: number, r2_: number, c2: number): XLSX.Range =>
    ({ s: { r: r1_, c: c1 }, e: { r: r2_, c: c2 } });
  ws['!merges'] = [
    merge(0, 0, 0, 17),
    merge(2, 0, 3, 0), merge(2, 5, 3, 5), merge(2, 14, 3, 14), merge(2, 15, 3, 15), merge(2, 16, 3, 16), merge(2, 17, 3, 17),
    merge(2, 1, 2, 4), merge(2, 6, 2, 9), merge(2, 10, 2, 13),
  ];
  ws['!cols'] = [8, 29, 26, 10, 10, 13, 21, 21, 21, 21, 21, 21, 21, 21, 16, 24, 60, 20].map(wch => ({ wch }));
  ws['!rows'] = [{ hpt: 85 }, {}, { hpt: 25 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '資產、列管品交接表');
  const n = new Date();
  const pad = (x: number): string => String(x).padStart(2, '0');
  const stamp = `${n.getFullYear()}${pad(n.getMonth() + 1)}${pad(n.getDate())}${pad(n.getHours())}${pad(n.getMinutes())}${pad(n.getSeconds())}`;
  XLSX.writeFile(wb, `ASS13070_資產、列管品${headline}表_${stamp}.xlsx`);
}
