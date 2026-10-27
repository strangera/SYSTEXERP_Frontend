import { QueryConditionItem } from './query-condition-registry';

export const MAX_LISTED_LABELS = 5;

export type ConditionDateKind = 'timeOne' | 'dateOne' | 'dateTimeOne' | 'dateMonthOne' | 'dateYearOne';

export interface ConditionOptionSource {
  options: readonly unknown[];
  optionLabel?: string;
  optionValue?: string;
  group?: boolean;
  groupChildren?: string;
}

type Scalar = string | number | boolean;

function isScalar(value: unknown): value is Scalar {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);
}

export function isEmptyValue(value: unknown): boolean {
  return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
}

/** 純文字／數字欄位：只收字串與數字，其他型別（物件等）一律不印 */
export function formatPlainValue(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

export function formatDateValue(value: unknown, kind: ConditionDateKind): string {
  if (typeof value === 'string') return value.trim();
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = value.getFullYear();
  const mm = pad(value.getMonth() + 1);
  const dd = pad(value.getDate());
  const hhmi = `${pad(value.getHours())}:${pad(value.getMinutes())}`;
  switch (kind) {
    case 'timeOne': return hhmi;
    case 'dateTimeOne': return `${yyyy}/${mm}/${dd} ${hhmi}`;
    case 'dateMonthOne': return `${yyyy}/${mm}`;
    case 'dateYearOne': return `${yyyy}`;
    default: return `${yyyy}/${mm}/${dd}`;
  }
}

export function formatNumberValue(
  value: unknown,
  format: { useGrouping?: boolean; minFractionDigits?: number; maxFractionDigits?: number; suffix?: string | null } = {},
): string {
  const num = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(num)) return '';
  const min = format.minFractionDigits ?? 0;
  const text = num.toLocaleString('en-US', {
    useGrouping: format.useGrouping ?? true,
    minimumFractionDigits: min,
    maximumFractionDigits: Math.max(min, format.maxFractionDigits ?? 0),
  });
  return format.suffix ? `${text}${format.suffix}` : text;
}

function flattenOptions(source: ConditionOptionSource): unknown[] {
  if (!source.group) return [...source.options];
  const children = source.groupChildren || 'items';
  return source.options.flatMap(group => {
    const items = isRecord(group) ? group[children] : null;
    return Array.isArray(items) ? items : [];
  });
}

function sameValue(a: unknown, b: unknown): boolean {
  return a === b || (isScalar(a) && isScalar(b) && String(a) === String(b));
}

function labelOfOption(option: unknown, optionLabel?: string): string | null {
  const raw = optionLabel ? (isRecord(option) ? option[optionLabel] : null) : option;
  return isScalar(raw) && raw !== '' ? String(raw) : null;
}

/** 依選項找出畫面上顯示的中文標籤；找不到回傳 null（呼叫端不印，不退回代碼或物件） */
export function optionLabelOf(source: ConditionOptionSource, value: unknown): string | null {
  for (const option of flattenOptions(source)) {
    const optionValue = source.optionValue ? (isRecord(option) ? option[source.optionValue] : undefined) : option;
    if (sameValue(optionValue, value)) return labelOfOption(option, source.optionLabel);
  }
  return isRecord(value) && source.optionLabel ? labelOfOption(value, source.optionLabel) : null;
}

/** 多選：超過 5 項印「已選 N 項」，否則列出標籤 */
export function summarizeSelection(values: readonly unknown[], labelOf: (value: unknown) => string | null): string {
  if (values.length > MAX_LISTED_LABELS) return `已選 ${values.length} 項`;
  const labels = values.map(labelOf).filter((label): label is string => !!label);
  return Array.from(new Set(labels)).join(', ');
}

export function formatRange(from: string, to: string): string {
  if (from && to) return `從 ${from} 到 ${to}`;
  if (from) return `從 ${from}`;
  if (to) return `到 ${to}`;
  return '';
}

/** 區間欄位：有統一 label 印「從 A 到 B」；起迄各自有標籤時分開兩條 */
export function rangeConditionItems(
  label: string,
  startLabel: string | undefined,
  endLabel: string | undefined,
  startText: string,
  endText: string,
): QueryConditionItem[] {
  if (label) return [{ label, text: formatRange(startText, endText) }];
  return [
    { label: startLabel ?? '', text: startText },
    { label: endLabel ?? '', text: endText },
  ];
}
