import { describe, expect, test } from 'bun:test';
import * as XLSX from 'xlsx';
import {
  buildExpenseExportRows,
  buildExpenseFileName,
  buildExpensesCsv,
  buildExpensesWorkbook,
  buildExpensesXlsxBytes,
  EXPENSE_EXPORT_HEADERS,
  readableTransactionLine,
  reportExportLabel,
  reportPeriodLine,
} from '../src/lib/export';
import { makeExpense } from './helpers';

function sampleExpenses() {
  return [
    makeExpense({
      id: 'exp-1',
      expense_name: 'Lunch, "special"\nwith friends',
      amount: 450.75,
      currency: 'INR',
      category: 'Food & Dining',
      transaction_date: '2026-12-20',
      payment_method: 'UPI',
      description: 'Note, with "quotes"',
      created_at: '2026-12-20T09:15:00.000Z',
    }),
    makeExpense({
      id: 'exp-2',
      expense_name: 'Design book',
      amount: 29.99,
      currency: 'USD',
      category: 'Education',
      transaction_date: '2026-12-18',
      payment_method: 'Credit Card',
      description: null,
      created_at: '2026-12-18T18:00:00.000Z',
    }),
  ];
}

describe('CSV export', () => {
  test('contains real rows, exact headers, BOM and proper escaping', () => {
    const csv = buildExpensesCsv(sampleExpenses());
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.endsWith('\r\n')).toBe(true);
    const [header, first] = csv.slice(1).split('\r\n');
    expect(header).toBe(EXPENSE_EXPORT_HEADERS.join(','));
    expect(header).toBe(
      'Expense ID,Expense Name,Amount,Currency,Category,Transaction Date,Payment Method,Description,Created At',
    );
    expect(first).toBe(
      'exp-1,"Lunch, ""special""\nwith friends",450.75,INR,Food & Dining,2026-12-20,UPI,"Note, with ""quotes""",2026-12-20T09:15:00.000Z',
    );
    expect(csv).toContain('exp-2,Design book,29.99,USD,Education,2026-12-18,Credit Card,,2026-12-18T18:00:00.000Z');
    expect(csv).not.toContain('undefined');
    expect(csv).not.toContain('NaN');
  });

  test('empty export still has a header', () => {
    const csv = buildExpensesCsv([]);
    expect(csv).toBe(`\uFEFF${EXPENSE_EXPORT_HEADERS.join(',')}\r\n`);
  });

  test('export rows keep the original currency and numeric amount', () => {
    const rows = buildExpenseExportRows(sampleExpenses());
    expect(rows).toHaveLength(2);
    expect(rows[0].Amount).toBe(450.75);
    expect(rows[0].Currency).toBe('INR');
    expect(rows[1].Currency).toBe('USD');
    expect(rows[1].Description).toBe('');
  });
});

describe('Excel export', () => {
  test('builds a real xlsx workbook that reads back with the same data', () => {
    const expenses = sampleExpenses();
    const bytes = buildExpensesXlsxBytes(expenses);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBeGreaterThan(1000);
    // XLSX files are ZIP archives.
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);

    const workbook = XLSX.read(bytes, { type: 'array' });
    expect(workbook.SheetNames).toEqual(['Expenses']);
    const sheet = workbook.Sheets.Expenses;
    const matrix = XLSX.utils.sheet_to_json<(string | number)[]>(sheet, { header: 1, raw: true });
    expect(matrix[0]).toEqual([...EXPENSE_EXPORT_HEADERS]);
    expect(matrix).toHaveLength(3);
    expect(matrix[1][0]).toBe('exp-1');
    expect(matrix[1][1]).toBe('Lunch, "special"\nwith friends');
    expect(matrix[1][2]).toBe(450.75);
    expect(matrix[1][3]).toBe('INR');
    expect(matrix[1][4]).toBe('Food & Dining');
    expect(matrix[1][5]).toBe('2026-12-20');
    expect(matrix[1][6]).toBe('UPI');
    expect(matrix[1][7]).toBe('Note, with "quotes"');
    expect(matrix[1][8]).toBe('2026-12-20T09:15:00.000Z');
    expect(matrix[2][3]).toBe('USD');
    expect(matrix[2][2]).toBe(29.99);
  });

  test('workbook header row is present even with no transactions', () => {
    const workbook = buildExpensesWorkbook([]);
    const matrix = XLSX.utils.sheet_to_json<(string | number)[]>(workbook.Sheets.Expenses, { header: 1 });
    expect(matrix[0]).toEqual([...EXPENSE_EXPORT_HEADERS]);
    expect(matrix).toHaveLength(1);
  });
});

describe('export naming', () => {
  test('single, multiple and no currencies', () => {
    const both = sampleExpenses();
    expect(buildExpenseFileName(both, 'All transactions', 'xlsx')).toBe('my-spents-all-transactions-multi-currency.xlsx');
    expect(buildExpenseFileName([both[0]], 'December 2026', 'csv')).toBe('my-spents-december-2026-INR.csv');
    expect(buildExpenseFileName([both[1]], 'All', 'xlsx')).toBe('my-spents-all-USD.xlsx');
    expect(buildExpenseFileName([], '!!!', 'csv')).toMatch(/^my-spents-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(buildExpenseFileName(both, 'A very long scope name that should be cut down for a safe file name', 'csv')).toBe(
      'my-spents-a-very-long-scope-name-that-should-be-cu-multi-currency.csv',
    );
  });

  test('report labels', () => {
    expect(reportExportLabel('2026-12', 'INR')).toBe('December-2026-INR');
    expect(reportPeriodLine('2026-12', 'INR')).toBe('December 2026 · INR');
    expect(readableTransactionLine(makeExpense({ expense_name: 'Coffee', transaction_date: '2026-12-05' }))).toBe(
      'Coffee · 5 Dec 2026',
    );
  });
});
