import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  getDaysInMonth,
  isSameDay,
  isSameMonth,
  isValid,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import type { Expense } from './types';

export type RangePreset =
  | 'this_month'
  | 'last_month'
  | 'last_3_months'
  | 'last_6_months'
  | 'this_year'
  | 'all_time'
  | 'custom';

export const RANGE_PRESET_OPTIONS: { value: RangePreset; label: string }[] = [
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'last_3_months', label: 'Last 3 months' },
  { value: 'last_6_months', label: 'Last 6 months' },
  { value: 'this_year', label: 'This year' },
  { value: 'all_time', label: 'All time' },
];

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(iso: string | null | undefined): Date {
  if (!iso) return new Date();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return new Date();
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return isValid(date) ? date : new Date();
}

export function isISODate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = parseLocalDate(value);
  return isValid(date) && toISODate(date) === value;
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function monthKeyFromDate(date: Date): string {
  return format(date, 'yyyy-MM');
}

export function monthKeyFromISO(iso: string): string {
  return iso.slice(0, 7);
}

export function monthDate(monthKey: string): Date {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y || new Date().getFullYear(), (m || 1) - 1, 1);
}

export function monthBounds(monthKey: string): { from: string; to: string } {
  const start = monthDate(monthKey);
  return { from: toISODate(startOfMonth(start)), to: toISODate(endOfMonth(start)) };
}

export function currentMonthKey(nowISO: string = todayISO()): string {
  return nowISO.slice(0, 7);
}

export function previousMonthKey(monthKey: string): string {
  return monthKeyFromDate(subMonths(monthDate(monthKey), 1));
}

export function addMonthsToKey(monthKey: string, amount: number): string {
  return monthKeyFromDate(addMonths(monthDate(monthKey), amount));
}

export function daysInMonthKey(monthKey: string): number {
  return getDaysInMonth(monthDate(monthKey));
}

/** Days passed in the month, counting today. Past months count as full months. */
export function elapsedDaysInMonth(monthKey: string, nowISO: string = todayISO()): number {
  const nowMonth = currentMonthKey(nowISO);
  if (monthKey === nowMonth) return parseLocalDate(nowISO).getDate();
  if (monthKey < nowMonth) return daysInMonthKey(monthKey);
  return 0;
}

export function formatDateDisplay(iso: string, nowISO: string = todayISO()): string {
  if (!isISODate(iso)) return '—';
  if (iso === nowISO) return 'Today';
  const date = parseLocalDate(iso);
  const now = parseLocalDate(nowISO);
  if (differenceInCalendarDays(now, date) === 1) return 'Yesterday';
  if (date.getFullYear() === now.getFullYear()) return format(date, 'd MMM');
  return format(date, 'd MMM yyyy');
}

export function formatDateLong(iso: string): string {
  if (!isISODate(iso)) return '—';
  return format(parseLocalDate(iso), 'd MMM yyyy');
}

export function formatDateWithWeekday(iso: string): string {
  if (!isISODate(iso)) return '—';
  return format(parseLocalDate(iso), 'EEE, d MMM yyyy');
}

export function formatMonthLabel(monthKey: string, style: 'short' | 'long' = 'short'): string {
  const date = monthDate(monthKey);
  if (style === 'long') return format(date, 'MMMM yyyy');
  const now = new Date();
  return date.getFullYear() === now.getFullYear() ? format(date, 'MMM') : format(date, 'MMM yy');
}

export function formatMonthLong(monthKey: string): string {
  return format(monthDate(monthKey), 'MMMM yyyy');
}

export function formatShortDate(iso: string): string {
  return format(parseLocalDate(iso), 'd MMM');
}

export function formatDayNumber(iso: string): string {
  return format(parseLocalDate(iso), 'd');
}

export function formatWeekdayShort(iso: string): string {
  return format(parseLocalDate(iso), 'EEE');
}

export function startOfWeekISO(iso: string): string {
  return toISODate(startOfWeek(parseLocalDate(iso), { weekStartsOn: 1 }));
}

export function endOfWeekISO(iso: string): string {
  return toISODate(endOfWeek(parseLocalDate(iso), { weekStartsOn: 1 }));
}

export function addDaysISO(iso: string, days: number): string {
  return toISODate(addDays(parseLocalDate(iso), days));
}

export function listDays(from: string, to: string): string[] {
  if (from > to) return [];
  try {
    return eachDayOfInterval({ start: parseLocalDate(from), end: parseLocalDate(to) }).map(toISODate);
  } catch {
    return [];
  }
}

export function getPresetRange(
  preset: Exclude<RangePreset, 'custom'>,
  nowISO: string = todayISO(),
  expenses: Expense[] = [],
): { from: string; to: string } {
  const now = parseLocalDate(nowISO);
  const thisMonthStart = startOfMonth(now);
  switch (preset) {
    case 'this_month':
      return { from: toISODate(thisMonthStart), to: nowISO };
    case 'last_month': {
      const last = subMonths(thisMonthStart, 1);
      return { from: toISODate(startOfMonth(last)), to: toISODate(endOfMonth(last)) };
    }
    case 'last_3_months':
      return { from: toISODate(startOfMonth(subMonths(thisMonthStart, 2))), to: nowISO };
    case 'last_6_months':
      return { from: toISODate(startOfMonth(subMonths(thisMonthStart, 5))), to: nowISO };
    case 'this_year':
      return { from: toISODate(new Date(now.getFullYear(), 0, 1)), to: nowISO };
    case 'all_time': {
      if (expenses.length === 0) {
        return { from: toISODate(thisMonthStart), to: nowISO };
      }
      let min = expenses[0].transaction_date;
      let max = expenses[0].transaction_date;
      for (const expense of expenses) {
        if (expense.transaction_date < min) min = expense.transaction_date;
        if (expense.transaction_date > max) max = expense.transaction_date;
      }
      return { from: min, to: max > nowISO ? max : nowISO };
    }
  }
}

export function calendarCells(monthAnchor: Date): Date[] {
  const start = startOfWeek(startOfMonth(monthAnchor), { weekStartsOn: 1 });
  const end = endOfWeek(endOfMonth(monthAnchor), { weekStartsOn: 1 });
  return eachDayOfInterval({ start, end });
}

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function clampISO(iso: string, min?: string | null, max?: string | null): string {
  if (min && iso < min) return min;
  if (max && iso > max) return max;
  return iso;
}

export function isSameISODay(a: string, b: string): boolean {
  return isSameDay(parseLocalDate(a), parseLocalDate(b));
}

export function isSameISOMonth(a: string, b: string): boolean {
  return isSameMonth(parseLocalDate(a), parseLocalDate(b));
}

export function daysBetweenInclusive(from: string, to: string): number {
  return differenceInCalendarDays(parseLocalDate(to), parseLocalDate(from)) + 1;
}
