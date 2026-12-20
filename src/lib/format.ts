import { getCurrency } from './currencies';

export const MAX_AMOUNT = 999_999_999_999.99;

function safeNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function groupNumber(value: number, locale: string, decimals = 2): string {
  const rounded = Math.round((safeNumber(value) + Number.EPSILON) * 100) / 100;
  try {
    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(rounded);
  } catch {
    return rounded.toFixed(decimals);
  }
}

/** Formats an amount with the currency symbol. Never returns NaN or undefined. */
export function formatCurrency(value: unknown, currencyCode: string | null | undefined): string {
  const currency = getCurrency(currencyCode);
  const n = safeNumber(value);
  const sign = n < 0 ? '-' : '';
  return `${sign}${currency.symbol}${groupNumber(Math.abs(n), currency.locale, 2)}`;
}

/** A shorter form for chart labels. */
export function formatCompactCurrency(value: unknown, currencyCode: string | null | undefined): string {
  const currency = getCurrency(currencyCode);
  const n = safeNumber(value);
  const abs = Math.abs(n);
  if (abs < 1000) {
    return `${n < 0 ? '-' : ''}${currency.symbol}${Math.round(abs)}`;
  }
  try {
    const compact = new Intl.NumberFormat(currency.locale, {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(abs);
    return `${n < 0 ? '-' : ''}${currency.symbol}${compact}`;
  } catch {
    if (abs >= 1_000_000_000) return `${n < 0 ? '-' : ''}${currency.symbol}${(abs / 1_000_000_000).toFixed(1)}B`;
    if (abs >= 1_000_000) return `${n < 0 ? '-' : ''}${currency.symbol}${(abs / 1_000_000).toFixed(1)}M`;
    return `${n < 0 ? '-' : ''}${currency.symbol}${(abs / 1000).toFixed(1)}K`;
  }
}

/** Formats a plain number with grouping and up to two decimals. */
export function formatNumber(value: unknown, decimals = 0): string {
  const n = safeNumber(value);
  try {
    return new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(n);
  } catch {
    return n.toFixed(decimals);
  }
}

export function formatPercent(value: unknown, decimals = 1): string {
  const n = safeNumber(value);
  return `${Math.abs(n).toFixed(decimals)}%`;
}

export function roundMoney(value: unknown): number {
  const n = safeNumber(value);
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Removes invalid characters while a user types an amount. */
export function sanitizeAmountInput(text: string): string {
  let cleaned = (text || '').replace(/[^0-9.]/g, '');
  const firstDot = cleaned.indexOf('.');
  if (firstDot !== -1) {
    const whole = cleaned.slice(0, firstDot);
    const fraction = cleaned.slice(firstDot + 1).replace(/\./g, '').slice(0, 2);
    cleaned = `${whole}.${fraction}`;
  }
  const [wholePart] = cleaned.split('.');
  const trimmedWhole = wholePart.replace(/^0+(?=\d)/, '');
  const rebuilt = cleaned.includes('.') ? `${trimmedWhole || '0'}.${cleaned.split('.')[1] ?? ''}` : trimmedWhole;
  return rebuilt.slice(0, 15);
}

export interface AmountValidationResult {
  valid: boolean;
  value: number | null;
  error: string | null;
}

export function validateAmount(raw: string | number, label = 'Amount'): AmountValidationResult {
  const text = typeof raw === 'number' ? String(raw) : (raw || '').trim();
  if (!text) {
    return { valid: false, value: null, error: `${label} is required.` };
  }
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return { valid: false, value: null, error: `Enter a valid ${label.toLowerCase()} with up to 2 decimal places.` };
  }
  const value = Number(text);
  if (!Number.isFinite(value)) {
    return { valid: false, value: null, error: `Enter a valid ${label.toLowerCase()}.` };
  }
  if (value <= 0) {
    return { valid: false, value: null, error: `${label} must be greater than zero.` };
  }
  if (value > MAX_AMOUNT) {
    return { valid: false, value: null, error: `${label} is too large.` };
  }
  return { valid: true, value: roundMoney(value), error: null };
}

/** Joins totals for several currencies without ever adding them together. */
export function formatCurrencyTotals(
  totals: { currency: string; total: number }[],
  options: { includeZero?: boolean } = {},
): string {
  const filtered = totals.filter((item) => options.includeZero || Math.abs(safeNumber(item.total)) > 0);
  if (filtered.length === 0) {
    return '';
  }
  return filtered.map((item) => formatCurrency(item.total, item.currency)).join('  ·  ');
}

export function initialsFromName(name: string | null | undefined, fallback = 'MS'): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function firstNameFromName(name: string | null | undefined, fallback = 'there'): string {
  const first = (name || '').trim().split(/\s+/).filter(Boolean)[0];
  return first || fallback;
}
