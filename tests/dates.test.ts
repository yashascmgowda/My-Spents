import { describe, expect, test } from 'bun:test';
import {
  addDaysISO,
  addMonthsToKey,
  calendarCells,
  daysBetweenInclusive,
  daysInMonthKey,
  elapsedDaysInMonth,
  formatDateDisplay,
  formatMonthLong,
  formatShortDate,
  getPresetRange,
  isISODate,
  listDays,
  monthBounds,
  previousMonthKey,
  toISODate,
} from '../src/lib/dates';
import type { Expense } from '../src/lib/types';
import { makeExpense } from './helpers';

describe('date helpers', () => {
  test('ISO validation rejects impossible dates', () => {
    expect(isISODate('2026-12-20')).toBe(true);
    expect(isISODate('2028-02-29')).toBe(true);
    expect(isISODate('2026-02-29')).toBe(false);
    expect(isISODate('2026-13-01')).toBe(false);
    expect(isISODate('2026-04-31')).toBe(false);
    expect(isISODate('20-12-2026')).toBe(false);
    expect(isISODate('')).toBe(false);
    expect(isISODate(null)).toBe(false);
  });

  test('month bounds handle leap years', () => {
    expect(monthBounds('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(monthBounds('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(monthBounds('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(daysInMonthKey('2026-04')).toBe(30);
  });

  test('previous and shifted months cross year boundaries', () => {
    expect(previousMonthKey('2026-01')).toBe('2025-12');
    expect(addMonthsToKey('2026-01', -1)).toBe('2025-12');
    expect(addMonthsToKey('2026-12', 1)).toBe('2027-01');
    expect(addMonthsToKey('2026-03', -14)).toBe('2025-01');
  });

  test('elapsed days count today and full past months', () => {
    expect(elapsedDaysInMonth('2026-12', '2026-12-20')).toBe(20);
    expect(elapsedDaysInMonth('2026-11', '2026-12-20')).toBe(30);
    expect(elapsedDaysInMonth('2028-02', '2026-12-20')).toBe(0);
  });

  test('date formatting is human friendly', () => {
    expect(formatDateDisplay('2026-12-20', '2026-12-20')).toBe('Today');
    expect(formatDateDisplay('2026-12-19', '2026-12-20')).toBe('Yesterday');
    expect(formatDateDisplay('2026-12-15', '2026-12-20')).toBe('15 Dec');
    expect(formatDateDisplay('2025-12-15', '2026-12-20')).toBe('15 Dec 2025');
    expect(formatDateDisplay('not-a-date', '2026-12-20')).toBe('—');
    expect(formatShortDate('2026-12-05')).toBe('5 Dec');
    expect(formatMonthLong('2026-12')).toBe('December 2026');
    expect(formatMonthLong('2026-01')).toBe('January 2026');
  });

  test('addDaysISO and listDays stay on local calendar days', () => {
    expect(addDaysISO('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysISO('2026-03-01', -1)).toBe('2026-02-28');
    expect(listDays('2026-12-29', '2027-01-02')).toEqual([
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(listDays('2026-12-05', '2026-12-01')).toEqual([]);
    expect(daysBetweenInclusive('2026-12-01', '2026-12-20')).toBe(20);
    expect(daysBetweenInclusive('2026-12-20', '2026-12-20')).toBe(1);
  });

  test('calendar cells start on Monday and cover the month', () => {
    const cells = calendarCells(new Date(2026, 11, 1));
    expect(cells.length % 7).toBe(0);
    expect(toISODate(cells[0])).toBe('2026-11-30');
    expect(toISODate(cells[cells.length - 1])).toBe('2027-01-03');
    expect(cells.some((cell) => toISODate(cell) === '2026-12-20')).toBe(true);
  });
});

describe('analytics date presets', () => {
  const NOW = '2026-12-20';
  const range = (preset: Parameters<typeof getPresetRange>[0], expenses: Expense[] = []) => getPresetRange(preset, NOW, expenses);

  test('this month, last month, rolling months and year', () => {
    expect(range('this_month')).toEqual({ from: '2026-12-01', to: '2026-12-20' });
    expect(range('last_month')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(range('last_3_months')).toEqual({ from: '2026-10-01', to: '2026-12-20' });
    expect(range('last_6_months')).toEqual({ from: '2026-07-01', to: '2026-12-20' });
    expect(range('this_year')).toEqual({ from: '2026-01-01', to: '2026-12-20' });
  });

  test('January presets look at the previous year', () => {
    expect(getPresetRange('last_month', '2026-01-15', [])).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(getPresetRange('last_3_months', '2026-01-15', [])).toEqual({ from: '2025-11-01', to: '2026-01-15' });
    expect(getPresetRange('last_6_months', '2026-01-15', [])).toEqual({ from: '2025-08-01', to: '2026-01-15' });
  });

  test('all time spans the real records', () => {
    expect(range('all_time')).toEqual({ from: '2026-12-01', to: NOW });
    const expenses = [
      makeExpense({ transaction_date: '2025-03-04' }),
      makeExpense({ transaction_date: '2026-12-05' }),
      makeExpense({ transaction_date: '2026-07-19' }),
    ];
    expect(range('all_time', expenses)).toEqual({ from: '2025-03-04', to: NOW });
  });
});

