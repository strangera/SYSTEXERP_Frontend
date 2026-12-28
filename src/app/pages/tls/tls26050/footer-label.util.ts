/**
 * TLS26050/26060（含各櫃明細 Modal）footer 列匯出標籤：
 * 後端 Excel/PDF 匯出時 footer 第一欄優先讀 footer_label（沒有才固定顯示「總計」），
 * 館別小計列（group_name = A1/A2）顯示「A1總計」「A2總計」，全館列維持「總計」。
 */
export function withFooterLabel<T extends { group_name?: string | null }>(row: T): T & { footer_label: string } {
  const g = row.group_name?.trim();
  return { ...row, footer_label: !g || g.includes('總計') ? '總計' : `${g}總計` };
}
