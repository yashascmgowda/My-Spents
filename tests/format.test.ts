import { describe, expect, test } from 'bun:test';
import {
  firstNameFromName,
  formatCompactCurrency,
  formatCurrency,
  formatCurrencyTotals,
  formatNumber,
  formatPercent,
  initialsFromName,
  MAX_AMOUNT,
  roundMoney,
  sanitizeAmountInput,
  validateAmount,
} from '../src/lib/format';
import { getCurrency } from '../src/lib/currencies';
import { makeExpense } from './helpers';

describe('validateAmount', () => {
  test('accepts positive numbers with up to two decimals', () => {
    expect(validateAmount('1', 'Amount')).toEqual({ valid: true, value: 1, error: null });
    expect(validateAmount(' 1250.5 ')).toEqual({ valid: true, value: 1250.5, error: null });
    expect(validateAmount('0.99')).toEqual({ valid: true, value: 0.99, error: null });
    expect(validateAmount(42)).toEqual({ valid: true, value: 42, error: null });
    expect(validateAmount(10.25, 'Amount lent')).toEqual({ valid: true, value: 10.25, error: null });
    expect(validateAmount(String(MAX_AMOUNT)).valid).toBe(true);
  });

  test('rejects empty, zero, negative, malformed and too large values', () => {
    expect(validateAmount('')).toEqual({ valid: false, value: null, error: 'Amount is required.' });
    expect(validateAmount('   ').error).toBe('Amount is required.');
    expect(validateAmount('0').error).toBe('Amount must be greater than zero.');
    expect(validateAmount('0.00').error).toBe('Amount must be greater than zero.');
    expect(validateAmount('-50').error).toContain('Enter a valid amount');
    expect(validateAmount('12.345').error).toContain('up to 2 decimal places');
    expect(validateAmount('1,000').error).toContain('Enter a valid amount');
    expect(validateAmount('1e5').error).toContain('Enter a valid amount');
    expect(validateAmount('.5').error).toContain('Enter a valid amount');
    expect(validateAmount('12.').error).toContain('Enter a valid amount');
    expect(validateAmount('abc').error).toContain('Enter a valid amount');
    expect(validateAmount('1000000000000').error).toBe('Amount is too large.');
  });

  test('uses the supplied label in errors', () => {
    expect(validateAmount('', 'Repayment amount').error).toBe('Repayment amount is required.');
    expect(validateAmount('-1', 'Amount lent').error).toContain('amount lent');
  });
});

describe('sanitizeAmountInput', () => {
  test('keeps digits and one decimal point with two decimals', () => {
    expect(sanitizeAmountInput('₹1,234.567')).toBe('1234.56');
    expect(sanitizeAmountInput('12..3')).toBe('12.3');
    expect(sanitizeAmountInput('abc')).toBe('');
    expect(sanitizeAmountInput('007')).toBe('7');
    expect(sanitizeAmountInput('00.5')).toBe('0.5');
    expect(sanitizeAmountInput('.5')).toBe('0.5');
    expect(sanitizeAmountInput('12.')).toBe('12.');
    expect(sanitizeAmountInput('12.3456')).toBe('12.34');
    expect(sanitizeAmountInput('1'.repeat(30)).length).toBe(15);
  });
});

describe('currency formatting', () => {
  test('uses the right symbol and locale grouping', () => {
    const inr = getCurrency('INR');
    const usd = getCurrency('USD');
    expect(inr.symbol).toBe('₹');
    expect(formatCurrency(1234.5, 'INR')).toBe(
      `₹${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(1234.5)}`,
    );
    expect(formatCurrency(1234.5, 'USD')).toBe('$1,234.50');
    expect(formatCurrency(0, 'INR')).toBe('₹0.00');
    expect(formatCurrency(-25.5, 'USD')).toBe('-$25.50');
    expect(formatCurrency(10, 'EUR').startsWith('€')).toBe(true);
    expect(usd.code).toBe('USD');
  });

  test('never outputs NaN or undefined', () => {
    for (const bad of [Number.NaN, Infinity, -Infinity, null, undefined, 'abc']) {
      const text = formatCurrency(bad as unknown, 'INR');
      expect(text).toBe('₹0.00');
      expect(text).not.toContain('NaN');
    }
    expect(formatCompactCurrency(Number.NaN, 'INR')).toBe('₹0');
    expect(formatCompactCurrency(950, 'INR')).toBe('₹950');
    expect(formatCompactCurrency(15000, 'INR')).toContain('₹');
    expect(formatCompactCurrency(15000, 'INR')).not.toContain('NaN');
    expect(formatCompactCurrency(-15000, 'USD').startsWith('-$')).toBe(true);
  });

  test('unknown currency falls back to its code safely', () => {
    expect(formatCurrency(10, 'XYZ')).toBe('XYZ10.00');
    expect(formatCurrency(10, null)).toBe('₹10.00');
    expect(getCurrency(undefined).code).toBe('INR');
  });

  test('currency totals stay separate and are never added together', () => {
    const text = formatCurrencyTotals([
      { currency: 'INR', total: 1500 },
      { currency: 'USD', total: 200 },
      { currency: 'EUR', total: 0 },
    ]);
    expect(text).toContain('₹1,500.00');
    expect(text).toContain('$200.00');
    expect(text).not.toContain('1,700');
    expect(text).not.toContain('€');
    expect(text).toContain('  ·  ');
    expect(formatCurrencyTotals([{ currency: 'INR', total: 0 }])).toBe('');
    expect(formatCurrencyTotals([{ currency: 'INR', total: 0 }], { includeZero: true })).toBe('₹0.00');
    expect(formatCurrencyTotals([])).toBe('');
  });
});

describe('numbers, rounding and names', () => {
  test('rounds money to two decimals', () => {
    expect(roundMoney(10.005)).toBe(10.01);
    expect(roundMoney(10.004)).toBe(10);
    expect(roundMoney('12.346')).toBe(12.35);
    expect(roundMoney('oops')).toBe(0);
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
  });

  test('plain numbers and percentages', () => {
    expect(formatNumber(1234567)).toBe(new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(1234567));
    expect(formatNumber(12.345, 1)).toBe('12.3');
    expect(formatNumber(null)).toBe('0');
    expect(formatPercent(12.34)).toBe('12.3%');
    expect(formatPercent(-12.34)).toBe('12.3%');
    expect(formatPercent(12.34, 0)).toBe('12%');
    expect(formatPercent('bad')).toBe('0.0%');
  });

  test('initials and first names', () => {
    expect(initialsFromName('Aarav Sharma')).toBe('AS');
    expect(initialsFromName('Aarav')).toBe('AA');
    expect(initialsFromName('  ')).toBe('MS');
    expect(initialsFromName(null, 'U')).toBe('U');
    expect(firstNameFromName('  Aarav   Kumar Sharma ')).toBe('Aarav');
    expect(firstNameFromName('')).toBe('there');
  });

  test('fixture sanity for export tests', () => {
    expect(makeExpense().currency).toBe('INR');
  });
});
