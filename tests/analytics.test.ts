import { describe, expect, test } from 'bun:test';
import {
  buildDailyTrend,
  buildInsights,
  buildMonthlyTrend,
  filterExpenses,
  getAvailableCurrencies,
  getAverageDaily,
  getCategoryBreakdown,
  getDashboardSummary,
  getHighestDay,
  getMonthTotals,
  getPaymentMethodCounts,
  getPeriodComparison,
  groupExpenses,
  groupTotalsByCurrency,
  limitCategorySlices,
  percentChange,
  sortExpensesNewest,
  sumExpenses,
  trailingWindow,
  transactionsForCategory,
  trendDirection,
} from '../src/lib/analytics';
import type { Expense } from '../src/lib/types';
import { makeExpense } from './helpers';

const NOW = '2026-12-20';

function dataset(): Expense[] {
  return [
    makeExpense({ id: 'dec20-food', expense_name: 'Team lunch', amount: 300, category: 'Food & Dining', transaction_date: '2026-12-20', payment_method: 'Cash', created_at: '2026-12-20T12:00:00.000Z' }),
    makeExpense({ id: 'dec20-cab', expense_name: 'Cab home', amount: 100, category: 'Transportation', transaction_date: '2026-12-20', payment_method: 'UPI', created_at: '2026-12-20T11:00:00.000Z' }),
    makeExpense({ id: 'dec05-food', expense_name: 'Family dinner', amount: 600, category: 'Food & Dining', transaction_date: '2026-12-05', payment_method: 'UPI' }),
    makeExpense({ id: 'dec01-groceries', expense_name: 'Weekly groceries', amount: 200, category: 'Groceries', transaction_date: '2026-12-01', payment_method: 'Debit Card' }),
    makeExpense({ id: 'dec10-usd', expense_name: 'Online course', amount: 50, category: 'Education', transaction_date: '2026-12-10', currency: 'USD', payment_method: 'Credit Card' }),
    makeExpense({ id: 'nov15-food', expense_name: 'Dinner out', amount: 500, category: 'Food & Dining', transaction_date: '2026-11-15', payment_method: 'UPI' }),
    makeExpense({ id: 'nov20-cab', expense_name: 'Airport taxi', amount: 300, category: 'Transportation', transaction_date: '2026-11-20', payment_method: 'Cash' }),
    makeExpense({ id: 'nov05-shopping', expense_name: 'Winter jacket', amount: 200, category: 'Shopping', transaction_date: '2026-11-05', payment_method: 'Credit Card' }),
    makeExpense({ id: 'oct10-food', expense_name: 'Old dinner', amount: 400, category: 'Food & Dining', transaction_date: '2026-10-10', payment_method: 'UPI' }),
  ];
}

describe('dashboard summary', () => {
  test('separates currencies and computes monthly figures', () => {
    const summary = getDashboardSummary(dataset(), 'INR', NOW);
    expect(summary.monthKey).toBe('2026-12');
    expect(summary.previousMonthKey).toBe('2026-11');
    expect(summary.currency).toBe('INR');
    expect(summary.totalThisMonth).toBe(1200);
    expect(summary.previousMonthTotal).toBe(1000);
    expect(summary.difference).toBe(200);
    expect(summary.percentChange).toBeCloseTo(20, 5);
    expect(summary.direction).toBe('up');
    expect(summary.todayTotal).toBe(400);
    expect(summary.transactionCount).toBe(4);
    expect(summary.daysElapsed).toBe(20);
    expect(summary.averageDaily).toBe(60);
    expect(summary.highestExpense?.id).toBe('dec05-food');
  });

  test('USD summary ignores INR records', () => {
    const summary = getDashboardSummary(dataset(), 'USD', NOW);
    expect(summary.totalThisMonth).toBe(50);
    expect(summary.transactionCount).toBe(1);
    expect(summary.todayTotal).toBe(0);
    expect(summary.previousMonthTotal).toBe(0);
    expect(summary.direction).toBe('new');
    expect(summary.percentChange).toBeNull();
    expect(summary.averageDaily).toBe(2.5);
    expect(summary.highestExpense?.id).toBe('dec10-usd');
  });

  test('empty account shows zeros, never NaN', () => {
    const summary = getDashboardSummary([], 'INR', NOW);
    expect(summary.totalThisMonth).toBe(0);
    expect(summary.todayTotal).toBe(0);
    expect(summary.transactionCount).toBe(0);
    expect(summary.averageDaily).toBe(0);
    expect(summary.previousMonthTotal).toBe(0);
    expect(summary.difference).toBe(0);
    expect(summary.percentChange).toBeNull();
    expect(summary.direction).toBe('flat');
    expect(summary.highestExpense).toBeNull();
    expect(Number.isFinite(summary.averageDaily)).toBe(true);
  });

  test('first day of month uses one elapsed day', () => {
    const rows = [
      makeExpense({ amount: 200, transaction_date: '2026-12-01' }),
      makeExpense({ amount: 100, transaction_date: '2026-11-15' }),
    ];
    const summary = getDashboardSummary(rows, 'INR', '2026-12-01');
    expect(summary.daysElapsed).toBe(1);
    expect(summary.todayTotal).toBe(200);
    expect(summary.averageDaily).toBe(200);
    expect(summary.totalThisMonth).toBe(200);
    expect(summary.previousMonthTotal).toBe(100);
    expect(summary.direction).toBe('up');
    expect(summary.percentChange).toBe(100);
  });

  test('mid-month summary averages over elapsed days only', () => {
    const summary = getDashboardSummary(dataset(), 'INR', '2026-11-20');
    expect(summary.daysElapsed).toBe(20);
    expect(summary.totalThisMonth).toBe(1000);
    expect(summary.previousMonthTotal).toBe(400);
    expect(summary.direction).toBe('up');
    expect(summary.percentChange).toBeCloseTo(150, 5);
    expect(summary.averageDaily).toBe(50);
  });
});

describe('comparison and trend helpers', () => {
  test('trend directions and percent change', () => {
    expect(trendDirection(0, 0)).toBe('flat');
    expect(trendDirection(100, 0)).toBe('new');
    expect(trendDirection(100, 100)).toBe('flat');
    expect(trendDirection(120, 100)).toBe('up');
    expect(trendDirection(80, 100)).toBe('down');
    expect(percentChange(120, 100)).toBeCloseTo(20, 5);
    expect(percentChange(80, 100)).toBeCloseTo(-20, 5);
    expect(percentChange(100, 0)).toBeNull();
  });

  test('period comparison labels and counts', () => {
    const comparison = getPeriodComparison(dataset(), '2026-12', 'INR');
    expect(comparison.currentLabel).toBe('December 2026');
    expect(comparison.previousLabel).toBe('November 2026');
    expect(comparison.current).toBe(1200);
    expect(comparison.previous).toBe(1000);
    expect(comparison.currentCount).toBe(4);
    expect(comparison.previousCount).toBe(3);
    expect(comparison.difference).toBe(200);
    expect(comparison.direction).toBe('up');
  });

  test('January compares with December of the previous year', () => {
    const rows = [
      makeExpense({ amount: 250, transaction_date: '2026-01-10' }),
      makeExpense({ amount: 200, transaction_date: '2025-12-10' }),
    ];
    const comparison = getPeriodComparison(rows, '2026-01', 'INR');
    expect(comparison.previousMonthKey).toBe('2025-12');
    expect(comparison.previousLabel).toBe('December 2025');
    expect(comparison.current).toBe(250);
    expect(comparison.previous).toBe(200);
    expect(comparison.direction).toBe('up');
  });

  test('month totals filter by currency and bounds', () => {
    expect(getMonthTotals(dataset(), '2026-12', 'INR')).toEqual({ total: 1200, count: 4 });
    expect(getMonthTotals(dataset(), '2026-12', 'USD')).toEqual({ total: 50, count: 1 });
    expect(getMonthTotals(dataset(), '2026-09', 'INR')).toEqual({ total: 0, count: 0 });
  });
});

describe('category breakdown', () => {
  test('groups, sorts and computes percentages', () => {
    const slices = getCategoryBreakdown(dataset(), 'INR', { from: '2026-12-01', to: '2026-12-31' });
    expect(slices.map((slice) => slice.category)).toEqual(['Food & Dining', 'Groceries', 'Transportation']);
    expect(slices.map((slice) => slice.amount)).toEqual([900, 200, 100]);
    expect(slices.map((slice) => slice.count)).toEqual([2, 1, 1]);
    expect(slices[0].percentage).toBeCloseTo(75, 5);
    expect(slices.reduce((sum, slice) => sum + slice.percentage, 0)).toBeCloseTo(100, 5);
    expect(slices[0].icon).toBe('restaurant-outline');
    expect(slices[0].color).toBe('#F97316');
  });

  test('returns empty list when there is no spending', () => {
    expect(getCategoryBreakdown([], 'INR', { from: '2026-12-01', to: '2026-12-31' })).toEqual([]);
    expect(getCategoryBreakdown(dataset(), 'EUR', { from: '2026-12-01', to: '2026-12-31' })).toEqual([]);
  });

  test('uses user category metadata when available', () => {
    const slices = getCategoryBreakdown(dataset(), 'INR', { from: '2026-12-01', to: '2026-12-31' }, [
      { name: 'Food & Dining', icon: 'cafe-outline', color: '#123456' },
    ]);
    expect(slices[0].icon).toBe('cafe-outline');
    expect(slices[0].color).toBe('#123456');
  });

  test('limitCategorySlices keeps the total intact', () => {
    const slices = getCategoryBreakdown(dataset(), 'INR', { from: '2026-12-01', to: '2026-12-31' });
    const limited = limitCategorySlices(slices, 2);
    expect(limited).toHaveLength(3);
    expect(limited[2].category).toBe('Other categories');
    expect(limited[2].amount).toBe(100);
    expect(limited[2].count).toBe(1);
    expect(limited[2].percentage).toBeCloseTo(100 / 12, 5);
    expect(limited.reduce((sum, slice) => sum + slice.amount, 0)).toBe(1200);
    expect(limitCategorySlices(slices, 5)).toBe(slices);
  });

  test('category drilldown returns only matching transactions, newest first', () => {
    const rows = transactionsForCategory(dataset(), 'Food & Dining', { from: '2026-12-01', to: '2026-12-31' }, 'INR');
    expect(rows.map((row) => row.id)).toEqual(['dec20-food', 'dec05-food']);
  });
});

describe('monthly and daily trends', () => {
  test('monthly trend includes empty months and excludes other currencies', () => {
    const points = buildMonthlyTrend(dataset(), '2026-12', 4, 'INR');
    expect(points.map((point) => point.month)).toEqual(['2026-09', '2026-10', '2026-11', '2026-12']);
    expect(points.map((point) => point.total)).toEqual([0, 400, 1000, 1200]);
    expect(points.map((point) => point.count)).toEqual([0, 1, 3, 4]);
    expect(points.every((point) => point.label.length > 0 && point.fullLabel.length > 0)).toBe(true);
  });

  test('monthly trend crosses a year boundary', () => {
    const points = buildMonthlyTrend([], '2026-01', 3, 'INR');
    expect(points.map((point) => point.month)).toEqual(['2025-11', '2025-12', '2026-01']);
  });

  test('daily trend fills missing days with zeros', () => {
    const points = buildDailyTrend(dataset(), '2026-12-01', '2026-12-05', 'INR');
    expect(points).toHaveLength(5);
    expect(points.map((point) => point.date)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
    expect(points.map((point) => point.total)).toEqual([200, 0, 0, 0, 600]);
    expect(points.map((point) => point.count)).toEqual([1, 0, 0, 0, 1]);
    expect(points[0].dayNumber).toBe('01');
  });

  test('daily trend returns nothing for an inverted range', () => {
    expect(buildDailyTrend(dataset(), '2026-12-05', '2026-12-01', 'INR')).toEqual([]);
  });

  test('highest day returns the peak and ignores zero days', () => {
    const points = buildDailyTrend(dataset(), '2026-12-01', '2026-12-20', 'INR');
    expect(getHighestDay(points)?.date).toBe('2026-12-05');
    expect(getHighestDay(points)?.total).toBe(600);
    expect(getHighestDay(buildDailyTrend([], '2026-12-01', '2026-12-05', 'INR'))).toBeNull();
  });

  test('trailing window limits long ranges', () => {
    expect(trailingWindow('2026-01-01', '2026-12-20', 31)).toBe('2026-11-20');
    expect(trailingWindow('2026-12-01', '2026-12-20', 31)).toBe('2026-12-01');
    expect(trailingWindow('2026-12-20', '2026-12-20', 31)).toBe('2026-12-20');
  });

  test('average daily uses elapsed days only for current month', () => {
    // getAverageDaily expects rows already filtered to one currency.
    const inr = filterExpenses(dataset(), { currency: 'INR' });
    expect(getAverageDaily(inr, '2026-12-01', '2026-12-31', NOW)).toEqual({ average: 60, days: 20 });
    expect(getAverageDaily(inr, '2026-11-01', '2026-11-30', NOW)).toEqual({ average: 33.33, days: 30 });
    expect(getAverageDaily(inr, '2027-01-01', '2027-01-31', NOW)).toEqual({ average: 0, days: 0 });
  });
});

describe('insights', () => {
  test('no data produces no insights', () => {
    expect(buildInsights([], { from: '2026-12-01', to: '2026-12-20' }, 'INR', null, NOW)).toEqual([]);
    expect(buildInsights(dataset(), { from: '2026-12-01', to: '2026-12-20' }, 'EUR', null, NOW)).toEqual([]);
  });

  test('insights are based on real transactions for the range', () => {
    const insights = buildInsights(dataset(), { from: '2026-12-01', to: '2026-12-20' }, 'INR', null, NOW);
    const byId = new Map(insights.map((insight) => [insight.id, insight]));
    expect(Array.from(byId.keys()).sort()).toEqual(
      [
        'average-daily',
        'biggest-expense',
        'category-decrease',
        'category-increase',
        'lowest-category',
        'monthly-spending',
        'payment-pattern',
        'top-category',
      ].sort(),
    );
    expect(byId.get('top-category')?.value).toContain('900');
    expect(byId.get('top-category')?.description).toContain('Food & Dining');
    expect(byId.get('biggest-expense')?.value).toContain('600');
    expect(byId.get('biggest-expense')?.description).toContain('Family dinner');
    expect(byId.get('average-daily')?.value).toContain('60');
    expect(byId.get('monthly-spending')?.value).toContain('1,200');
    expect(byId.get('monthly-spending')?.description).toContain('20.0% more');
    expect(byId.get('category-increase')?.description).toContain('Food & Dining');
    expect(byId.get('category-increase')?.description).toContain('80.0%');
    expect(byId.get('category-decrease')?.description).toContain('Transportation');
    expect(byId.get('lowest-category')?.description).toContain('Transportation');
    expect(byId.get('payment-pattern')?.description).toContain('UPI was used for 2 of 4');
    for (const insight of insights) {
      expect(`${insight.title} ${insight.description} ${insight.value}`).not.toContain('NaN');
      expect(insight.description).not.toContain('undefined');
      expect(insight.value).not.toContain('undefined');
    }
  });

  test('insufficient data does not invent trends or lowest categories', () => {
    const rows = [makeExpense({ amount: 250, transaction_date: '2026-12-10', category: 'Shopping' })];
    const insights = buildInsights(rows, { from: '2026-12-01', to: '2026-12-20' }, 'INR', null, NOW);
    const ids = insights.map((insight) => insight.id);
    expect(ids).toContain('top-category');
    expect(ids).toContain('biggest-expense');
    expect(ids).toContain('average-daily');
    expect(ids).toContain('monthly-spending');
    expect(ids).not.toContain('lowest-category');
    expect(ids).not.toContain('payment-pattern');
    expect(ids).not.toContain('category-increase');
    expect(ids).not.toContain('category-decrease');
  });

  test('new category spending is called out without dividing by zero', () => {
    const rows = [
      makeExpense({ amount: 500, category: 'Food & Dining', transaction_date: '2026-11-10' }),
      makeExpense({ amount: 100, category: 'Food & Dining', transaction_date: '2026-12-10' }),
      makeExpense({ amount: 300, category: 'Travel', transaction_date: '2026-12-12' }),
    ];
    const insights = buildInsights(rows, { from: '2026-12-01', to: '2026-12-20' }, 'INR', null, NOW);
    const increase = insights.find((insight) => insight.id === 'category-increase');
    expect(increase?.title).toBe('New category spending');
    expect(increase?.description).toContain('Travel');
    expect(increase?.value).not.toContain('NaN');
    expect(increase?.value).not.toContain('Infinity');
  });
});

describe('currencies, sorting and grouping', () => {
  test('currency totals never combine different currencies', () => {
    const totals = groupTotalsByCurrency(dataset(), 'INR');
    expect(totals).toEqual([
      { currency: 'INR', total: 2600, count: 8 },
      { currency: 'USD', total: 50, count: 1 },
    ]);
    const usdFirst = groupTotalsByCurrency(dataset(), 'USD');
    expect(usdFirst.map((total) => total.currency)).toEqual(['USD', 'INR']);
    expect(groupTotalsByCurrency([], 'INR')).toEqual([]);
  });

  test('available currencies always include the default first', () => {
    const list = getAvailableCurrencies(dataset(), 'INR');
    expect(list.map((currency) => currency.code)).toEqual(['INR', 'USD']);
    const preferred = getAvailableCurrencies(dataset(), 'USD');
    expect(preferred.map((currency) => currency.code)).toEqual(['USD', 'INR']);
    const empty = getAvailableCurrencies([], 'EUR');
    expect(empty.map((currency) => currency.code)).toEqual(['EUR']);
    expect(empty[0].symbol).toBe('€');
  });

  test('filterExpenses combines currency and date bounds', () => {
    const rows = filterExpenses(dataset(), { from: '2026-11-01', to: '2026-11-30', currency: 'INR' });
    expect(rows).toHaveLength(3);
    expect(rows.every((row) => row.currency === 'INR' && row.transaction_date.startsWith('2026-11'))).toBe(true);
  });

  test('sortExpensesNewest orders by date then creation time', () => {
    const rows = sortExpensesNewest(dataset());
    expect(rows[0].id).toBe('dec20-food');
    expect(rows[1].id).toBe('dec20-cab');
    const dates = rows.map((row) => row.transaction_date);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  test('groupExpenses supports daily and monthly grouping', () => {
    const rows = sortExpensesNewest(filterExpenses(dataset(), { currency: 'INR' }));
    const daily = groupExpenses(rows, 'day');
    expect(daily[0].key).toBe('2026-12-20');
    expect(daily[0].items).toHaveLength(2);
    const monthly = groupExpenses(rows, 'month');
    expect(monthly.map((group) => group.key)).toEqual(['2026-12', '2026-11', '2026-10']);
    expect(monthly[0].items).toHaveLength(4);
  });

  test('sumExpenses ignores bad values', () => {
    const rows = [
      makeExpense({ amount: 10.1 }),
      makeExpense({ amount: 20.2 }),
      makeExpense({ amount: Number.NaN }),
    ];
    expect(sumExpenses(rows)).toBe(30.3);
  });

  test('payment method counts sort by usage', () => {
    const rows = filterExpenses(dataset(), { from: '2026-12-01', to: '2026-12-31', currency: 'INR' });
    const counts = getPaymentMethodCounts(rows);
    expect(counts[0]).toEqual({ method: 'UPI', count: 2 });
    expect(counts.reduce((sum, item) => sum + item.count, 0)).toBe(4);
  });
});
