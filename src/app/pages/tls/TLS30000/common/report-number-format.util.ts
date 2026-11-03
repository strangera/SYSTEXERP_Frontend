const formatFixed = (value: unknown, digits: number): string => {
  if (value === null || value === undefined || value === '') return '';
  const n = Number(value);
  if (Number.isNaN(n)) return '';
  const text = new Intl.NumberFormat('zh-TW', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
  return text.replace(/^[-−](0(\.0+)?)$/, '$1');
};

/** 營業額／客單價／消費客單等：四捨五入取整數、千分位 */
export const formatReportInt = (value: unknown): string => formatFixed(value, 0);

/** 坪數：固定 2 位小數、千分位 */
export const formatReportSpace = (value: unknown): string => formatFixed(value, 2);

/** 達成率／成長率／完成率（後端給的是比例，例如 0.855）：×100 後固定 1 位小數 + % */
export const formatReportRatio = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '';
  return formatReportRate(Number(value) * 100);
};

/** 達成率／成長率／完成率：固定 1 位小數 + %（值本身已是百分比數字，不再 ×100） */
export const formatReportRate = (value: unknown): string => {
  const text = formatFixed(value, 1);
  return text ? `${text}%` : '';
};
