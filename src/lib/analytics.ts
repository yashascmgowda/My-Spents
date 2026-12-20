import { getCategoryMeta, type CategoryMeta } from './categories';
import { getCurrency, type CurrencyInfo } from './currencies';
import {
  addDaysISO,
  addMonthsToKey,
  currentMonthKey,
  daysBetweenInclusive,
  elapsedDaysInMonth,
  formatDateLong,
  formatMonthLabel,
  formatMonthLong,
  formatShortDate,
  listDays,
  monthBounds,
  monthKeyFromISO,
  previousMonthKey,
} from './dates';
import { formatCurrency, formatPercent, roundMoney } from './format';
import type { Category, Expense } from './types';

export type CategoryLike = Pick<Category, 'name' | 'icon' | 'color'>;
export type TrendDirection = 'up' | 'down' | 'flat' | 'new';

export interface DateRange {
  from: string;
  to: string;
}

export interface CurrencyTotal {
  currency: string;
  total: number;
  count: number;
}

export interface DashboardSummary {
  currency: string;
  monthKey: string;
  previousMonthKey: string;
  totalThisMonth: number;
  todayTotal: number;
  transactionCount: number;
  averageDaily: number;
  previousMonthTotal: number;
  difference: number;
  percentChange: number | null;
  direction: TrendDirection;
  daysElapsed: number;
  highestExpense: Expense | null;
}

export interface PeriodComparison {
  monthKey: string;
  previousMonthKey: string;
  currency: string;
  currentLabel: string;
  previousLabel: string;
  current: number;
  previous: number;
  currentCount: number;
  previousCount: number;
  difference: number;
  percentChange: number | null;
  direction: TrendDirection;
}

export interface MonthlyPoint {
  month: string;
  label: string;
  fullLabel: string;
  total: number;
  count: number;
}

export interface DailyPoint {
  date: string;
  label: string;
  dayNumber: string;
  weekday: string;
  total: number;
  count: number;
}

export interface CategorySlice {
  category: string;
  amount: number;
  count: number;
  percentage: number;
  color: string;
  icon: string;
  isCustom?: boolean;
}

export type InsightTone = 'purple' | 'green' | 'orange' | 'blue' | 'rose' | 'slate';

export interface Insight {
  id: string;
  title: string;
  description: string;
  value: string;
  icon: string;
  tone: InsightTone;
}

function cleanAmount(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? roundMoney(n) : 0;
}

export function sumExpenses(expenses: Expense[]): number {
  return roundMoney(expenses.reduce((sum, expense) => sum + cleanAmount(expense.amount), 0));
}

export function filterExpenses(
  expenses: Expense[],
  options: { from?: string | null; to?: string | null; currency?: string | null } = {},
): Expense[] {
  return expenses.filter((expense) => {
    if (options.currency && expense.currency !== options.currency) return false;
    if (options.from && expense.transaction_date < options.from) return false;
    if (options.to && expense.transaction_date > options.to) return false;
    return true;
  });
}

export function sortExpensesNewest(expenses: Expense[]): Expense[] {
  return [...expenses].sort((a, b) => {
    if (a.transaction_date !== b.transaction_date) return a.transaction_date < b.transaction_date ? 1 : -1;
    if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1;
    return b.id.localeCompare(a.id);
  });
}

export function trendDirection(current: number, previous: number): TrendDirection {
  const c = cleanAmount(current);
  const p = cleanAmount(previous);
  if (c === 0 && p === 0) return 'flat';
  if (p === 0 && c > 0) return 'new';
  if (Math.abs(c - p) < 0.005) return 'flat';
  return c > p ? 'up' : 'down';
}

export function percentChange(current: number, previous: number): number | null {
  const c = cleanAmount(current);
  const p = cleanAmount(previous);
  if (p === 0) return null;
  return ((c - p) / p) * 100;
}

export function getMonthTotals(
  expenses: Expense[],
  monthKey: string,
  currency?: string | null,
): { total: number; count: number } {
  const { from, to } = monthBounds(monthKey);
  const rows = filterExpenses(expenses, { from, to, currency });
  return { total: sumExpenses(rows), count: rows.length };
}

export function getPeriodComparison(
  expenses: Expense[],
  monthKey: string,
  currency: string,
): PeriodComparison {
  const prevKey = previousMonthKey(monthKey);
  const current = getMonthTotals(expenses, monthKey, currency);
  const previous = getMonthTotals(expenses, prevKey, currency);
  const difference = roundMoney(current.total - previous.total);
  return {
    monthKey,
    previousMonthKey: prevKey,
    currency,
    currentLabel: formatMonthLong(monthKey),
    previousLabel: formatMonthLong(prevKey),
    current: current.total,
    previous: previous.total,
    currentCount: current.count,
    previousCount: previous.count,
    difference,
    percentChange: percentChange(current.total, previous.total),
    direction: trendDirection(current.total, previous.total),
  };
}

export function getDashboardSummary(
  expenses: Expense[],
  currency: string,
  nowISO: string,
): DashboardSummary {
  const monthKey = currentMonthKey(nowISO);
  const comparison = getPeriodComparison(expenses, monthKey, currency);
  const { from, to } = monthBounds(monthKey);
  const monthRows = filterExpenses(expenses, { from, to, currency });
  const todayRows = filterExpenses(monthRows, { from: nowISO, to: nowISO });
  const daysElapsed = Math.max(1, elapsedDaysInMonth(monthKey, nowISO));
  const highestExpense = monthRows.reduce<Expense | null>((best, expense) => {
    if (!best || cleanAmount(expense.amount) > cleanAmount(best.amount)) return expense;
    return best;
  }, null);

  return {
    currency,
    monthKey,
    previousMonthKey: comparison.previousMonthKey,
    totalThisMonth: comparison.current,
    todayTotal: sumExpenses(todayRows),
    transactionCount: comparison.currentCount,
    averageDaily: roundMoney(comparison.current / daysElapsed),
    previousMonthTotal: comparison.previous,
    difference: comparison.difference,
    percentChange: comparison.percentChange,
    direction: comparison.direction,
    daysElapsed,
    highestExpense,
  };
}

export function buildMonthlyTrend(
  expenses: Expense[],
  endMonthKey: string,
  months: number,
  currency: string,
): MonthlyPoint[] {
  const count = Math.max(1, Math.floor(months));
  const points: MonthlyPoint[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const key = addMonthsToKey(endMonthKey, -i);
    const totals = getMonthTotals(expenses, key, currency);
    points.push({
      month: key,
      label: formatMonthLabel(key, 'short'),
      fullLabel: formatMonthLong(key),
      total: totals.total,
      count: totals.count,
    });
  }
  return points;
}

export function buildDailyTrend(
  expenses: Expense[],
  from: string,
  to: string,
  currency: string,
): DailyPoint[] {
  if (from > to) return [];
  const byDate = new Map<string, { total: number; count: number }>();
  for (const expense of filterExpenses(expenses, { from, to, currency })) {
    const entry = byDate.get(expense.transaction_date) ?? { total: 0, count: 0 };
    entry.total = roundMoney(entry.total + cleanAmount(expense.amount));
    entry.count += 1;
    byDate.set(expense.transaction_date, entry);
  }
  return listDays(from, to).map((date) => {
    const entry = byDate.get(date) ?? { total: 0, count: 0 };
    return {
      date,
      label: formatShortDate(date),
      dayNumber: date.slice(8, 10),
      weekday: formatShortDate(date),
      total: entry.total,
      count: entry.count,
    };
  });
}

export function getHighestDay(points: DailyPoint[]): DailyPoint | null {
  return points.reduce<DailyPoint | null>((best, point) => {
    if (point.total <= 0) return best;
    if (!best || point.total > best.total) return point;
    return best;
  }, null);
}

export function getCategoryBreakdown(
  expenses: Expense[],
  currency: string,
  range: DateRange | null,
  categories?: CategoryLike[] | null,
): CategorySlice[] {
  const rows = filterExpenses(expenses, { from: range?.from, to: range?.to, currency });
  const total = sumExpenses(rows);
  if (total <= 0) return [];
  const grouped = new Map<string, { amount: number; count: number }>();
  for (const expense of rows) {
    const key = expense.category || 'Other';
    const entry = grouped.get(key) ?? { amount: 0, count: 0 };
    entry.amount = roundMoney(entry.amount + cleanAmount(expense.amount));
    entry.count += 1;
    grouped.set(key, entry);
  }
  const slices: CategorySlice[] = [];
  for (const [category, entry] of grouped) {
    const meta = getCategoryMeta(category, categories);
    slices.push({
      category,
      amount: entry.amount,
      count: entry.count,
      percentage: (entry.amount / total) * 100,
      color: meta.color,
      icon: meta.icon,
      isCustom: !meta.is_default && !categories?.some((c) => c.name === category),
    });
  }
  return slices.sort((a, b) => b.amount - a.amount || b.count - a.count || a.category.localeCompare(b.category));
}

/** Keeps the largest categories and combines the rest into one slice. */
export function limitCategorySlices(slices: CategorySlice[], limit: number): CategorySlice[] {
  if (slices.length <= limit) return slices;
  const top = slices.slice(0, limit);
  const rest = slices.slice(limit);
  const restAmount = roundMoney(rest.reduce((sum, slice) => sum + slice.amount, 0));
  const restCount = rest.reduce((sum, slice) => sum + slice.count, 0);
  const total = roundMoney(slices.reduce((sum, slice) => sum + slice.amount, 0));
  if (restAmount <= 0 || total <= 0) return top;
  return [
    ...top,
    {
      category: 'Other categories',
      amount: restAmount,
      count: restCount,
      percentage: (restAmount / total) * 100,
      color: '#94A3B8',
      icon: 'apps-outline',
    },
  ];
}

export function getAverageDaily(
  expenses: Expense[],
  from: string,
  to: string,
  nowISO: string,
): { average: number; days: number } {
  const effectiveTo = to > nowISO ? nowISO : to;
  if (from > effectiveTo) return { average: 0, days: 0 };
  const days = Math.max(1, daysBetweenInclusive(from, effectiveTo));
  const rows = filterExpenses(expenses, { from, to: effectiveTo });
  return { average: roundMoney(sumExpenses(rows) / days), days };
}

export function groupTotalsByCurrency(
  expenses: Expense[],
  preferredCurrency?: string | null,
): CurrencyTotal[] {
  const grouped = new Map<string, { total: number; count: number }>();
  for (const expense of expenses) {
    const code = (expense.currency || 'INR').toUpperCase();
    const entry = grouped.get(code) ?? { total: 0, count: 0 };
    entry.total = roundMoney(entry.total + cleanAmount(expense.amount));
    entry.count += 1;
    grouped.set(code, entry);
  }
  const totals = Array.from(grouped.entries()).map(([currency, entry]) => ({
    currency,
    total: entry.total,
    count: entry.count,
  }));
  totals.sort((a, b) => {
    const preferred = (preferredCurrency || '').toUpperCase();
    if (a.currency === preferred && b.currency !== preferred) return -1;
    if (b.currency === preferred && a.currency !== preferred) return 1;
    return a.currency.localeCompare(b.currency);
  });
  return totals;
}

export function getAvailableCurrencies(
  expenses: Expense[],
  defaultCurrency: string,
): CurrencyInfo[] {
  const preferred = (defaultCurrency || 'INR').toUpperCase();
  const codes = new Set<string>([preferred]);
  for (const expense of expenses) {
    if (expense.currency) codes.add(expense.currency.toUpperCase());
  }
  const codesList = Array.from(codes).sort((a, b) => {
    if (a === preferred && b !== preferred) return -1;
    if (b === preferred && a !== preferred) return 1;
    return a.localeCompare(b);
  });
  return codesList.map(getCurrency);
}

export function transactionsForCategory(
  expenses: Expense[],
  category: string,
  range: DateRange | null,
  currency: string,
): Expense[] {
  return sortExpensesNewest(
    filterExpenses(expenses, { from: range?.from, to: range?.to, currency }).filter(
      (expense) => expense.category === category,
    ),
  );
}

export function getPaymentMethodCounts(expenses: Expense[]): { method: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const expense of expenses) {
    const method = expense.payment_method || 'Other';
    counts.set(method, (counts.get(method) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([method, count]) => ({ method, count }))
    .sort((a, b) => b.count - a.count || a.method.localeCompare(b.method));
}

export function buildInsights(
  expenses: Expense[],
  range: DateRange,
  currency: string,
  categories: CategoryLike[] | null | undefined,
  nowISO: string,
): Insight[] {
  const rows = filterExpenses(expenses, { from: range.from, to: range.to, currency });
  if (rows.length === 0) return [];

  const insights: Insight[] = [];
  const slices = getCategoryBreakdown(rows, currency, null, categories);

  // 1. Highest spending category
  if (slices.length > 0) {
    const top = slices[0];
    insights.push({
      id: 'top-category',
      title: 'Highest spending category',
      description: `${top.category} took ${formatPercent(top.percentage)} of your spending across ${top.count} transaction${top.count === 1 ? '' : 's'}.`,
      value: formatCurrency(top.amount, currency),
      icon: top.icon,
      tone: 'purple',
    });
  }

  // 2. Most expensive transaction
  const highestExpense = rows.reduce((best, expense) =>
    cleanAmount(expense.amount) > cleanAmount(best.amount) ? expense : best,
  );
  insights.push({
    id: 'biggest-expense',
    title: 'Most expensive transaction',
    description: `${highestExpense.expense_name} · ${formatDateLong(highestExpense.transaction_date)} · ${highestExpense.category}.`,
    value: formatCurrency(highestExpense.amount, highestExpense.currency),
    icon: 'trending-up-outline',
    tone: 'orange',
  });

  // 3. Average daily expenses
  const avg = getAverageDaily(rows, range.from, range.to, nowISO);
  if (avg.days > 0) {
    insights.push({
      id: 'average-daily',
      title: 'Average daily spend',
      description: `Your spending averaged over ${avg.days} day${avg.days === 1 ? '' : 's'} in the selected period.`,
      value: formatCurrency(avg.average, currency),
      icon: 'calendar-outline',
      tone: 'blue',
    });
  }

  // 4. Monthly spending and comparison
  const comparisonMonth = monthKeyFromISO(range.to);
  const comparison = getPeriodComparison(expenses, comparisonMonth, currency);
  if (comparison.current > 0) {
    let description: string;
    if (comparison.direction === 'new') {
      description = `No spending was recorded in ${comparison.previousLabel}.`;
    } else if (comparison.direction === 'flat') {
      description = `This is the same as ${comparison.previousLabel}.`;
    } else {
      description = `${formatPercent(comparison.percentChange ?? 0)} ${comparison.direction === 'up' ? 'more' : 'less'} than ${comparison.previousLabel}.`;
    }
    insights.push({
      id: 'monthly-spending',
      title: `Spent in ${comparison.currentLabel}`,
      description,
      value: formatCurrency(comparison.current, currency),
      icon: 'bar-chart-outline',
      tone: 'rose',
    });
  }

  // 5 & 6. Categories that increased or decreased against the previous month
  if (comparison.previous > 0) {
    const { from: curFrom, to: curTo } = monthBounds(comparison.monthKey);
    const prevBounds = monthBounds(comparison.previousMonthKey);
    const currentRows = filterExpenses(rows, { from: curFrom, to: curTo });
    const previousRows = filterExpenses(expenses, {
      from: prevBounds.from,
      to: prevBounds.to,
      currency,
    });
    const sumByCategory = (list: Expense[]) => {
      const map = new Map<string, number>();
      for (const row of list) {
        const key = row.category || 'Other';
        map.set(key, roundMoney((map.get(key) ?? 0) + cleanAmount(row.amount)));
      }
      return map;
    };
    const currentByCategory = sumByCategory(currentRows);
    const previousByCategory = sumByCategory(previousRows);
    const names = new Set<string>([...currentByCategory.keys(), ...previousByCategory.keys()]);
    const deltas = Array.from(names).map((name) => ({
      name,
      current: currentByCategory.get(name) ?? 0,
      previous: previousByCategory.get(name) ?? 0,
      delta: roundMoney((currentByCategory.get(name) ?? 0) - (previousByCategory.get(name) ?? 0)),
    }));

    const increases = deltas.filter((d) => d.delta > 0).sort((a, b) => b.delta - a.delta);
    if (increases.length > 0) {
      const top = increases[0];
      const meta = getCategoryMeta(top.name, categories);
      const pct = top.previous > 0 ? formatPercent((top.delta / top.previous) * 100) : null;
      insights.push({
        id: 'category-increase',
        title: pct ? 'Category spending increased' : 'New category spending',
        description: pct
          ? `${top.name} is up ${pct} compared with ${comparison.previousLabel}.`
          : `${top.name} had no spending in ${comparison.previousLabel} and is new this month.`,
        value: `+${formatCurrency(top.delta, currency)}`,
        icon: meta.icon,
        tone: 'orange',
      });
    }

    const decreases = deltas.filter((d) => d.previous > 0 && d.delta < 0).sort((a, b) => a.delta - b.delta);
    if (decreases.length > 0) {
      const top = decreases[0];
      const meta = getCategoryMeta(top.name, categories);
      insights.push({
        id: 'category-decrease',
        title: 'Category spending decreased',
        description: `${top.name} is down ${formatPercent((Math.abs(top.delta) / top.previous) * 100)} compared with ${comparison.previousLabel}.`,
        value: `-${formatCurrency(Math.abs(top.delta), currency)}`,
        icon: meta.icon,
        tone: 'green',
      });
    }
  }

  // 7. Lowest spending category (only with 2+ categories)
  if (slices.length >= 2) {
    const lowest = slices[slices.length - 1];
    insights.push({
      id: 'lowest-category',
      title: 'Lowest spending category',
      description: `${lowest.category} had the smallest share at ${formatPercent(lowest.percentage)}.`,
      value: formatCurrency(lowest.amount, currency),
      icon: lowest.icon,
      tone: 'slate',
    });
  }

  // 8. Payment pattern (only meaningful with 2+ transactions)
  if (rows.length >= 2) {
    const methods = getPaymentMethodCounts(rows);
    if (methods.length > 0 && methods[0].count > 0) {
      const top = methods[0];
      const share = (top.count / rows.length) * 100;
      insights.push({
        id: 'payment-pattern',
        title: 'Payment pattern',
        description: `${top.method} was used for ${top.count} of ${rows.length} transactions in this period.`,
        value: formatPercent(share, 0),
        icon: 'card-outline',
        tone: 'blue',
      });
    }
  }

  return insights;
}

/** Groups filtered expenses by date (daily) or month (monthly), preserving input order. */
export function groupExpenses<T extends 'day' | 'month'>(
  expenses: Expense[],
  mode: T,
): { key: string; items: Expense[] }[] {
  const groups = new Map<string, Expense[]>();
  for (const expense of expenses) {
    const key = mode === 'day' ? expense.transaction_date : monthKeyFromISO(expense.transaction_date);
    const list = groups.get(key) ?? [];
    list.push(expense);
    groups.set(key, list);
  }
  return Array.from(groups.entries()).map(([key, items]) => ({ key, items }));
}

/** Builds a safe window ending at `to` with at most `maxDays` days. */
export function trailingWindow(from: string, to: string, maxDays: number): string {
  if (from >= to) return from;
  const days = daysBetweenInclusive(from, to);
  if (days <= maxDays) return from;
  return addDaysISO(to, -(maxDays - 1));
}
