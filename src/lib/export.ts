import * as XLSX from 'xlsx';
import { formatDateLong, formatMonthLong, formatMonthLabel, todayISO } from './dates';
import type { Expense } from './types';

export const EXPENSE_EXPORT_HEADERS = [
  'Expense ID',
  'Expense Name',
  'Amount',
  'Currency',
  'Category',
  'Transaction Date',
  'Payment Method',
  'Description',
  'Created At',
] as const;

export type ExpenseExportRow = Record<(typeof EXPENSE_EXPORT_HEADERS)[number], string | number>;

export function buildExpenseExportRows(expenses: Expense[]): ExpenseExportRow[] {
  return expenses.map((expense) => ({
    'Expense ID': expense.id,
    'Expense Name': expense.expense_name,
    Amount: Number.isFinite(Number(expense.amount)) ? Number(expense.amount) : 0,
    Currency: expense.currency,
    Category: expense.category,
    'Transaction Date': expense.transaction_date,
    'Payment Method': expense.payment_method,
    Description: expense.description ?? '',
    'Created At': expense.created_at,
  }));
}

function csvEscape(value: string | number): string {
  const text = String(value ?? '');
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** CSV text with a UTF-8 BOM so Excel shows currency symbols correctly. */
export function buildExpensesCsv(expenses: Expense[]): string {
  const rows = buildExpenseExportRows(expenses);
  const lines = [EXPENSE_EXPORT_HEADERS.map(csvEscape).join(',')];
  for (const row of rows) {
    lines.push(EXPENSE_EXPORT_HEADERS.map((header) => csvEscape(row[header])).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function buildExpensesWorkbook(expenses: Expense[]): XLSX.WorkBook {
  const rows = buildExpenseExportRows(expenses);
  const worksheet = XLSX.utils.json_to_sheet(rows, { header: [...EXPENSE_EXPORT_HEADERS] });
  worksheet['!cols'] = [
    { wch: 38 },
    { wch: 28 },
    { wch: 14 },
    { wch: 10 },
    { wch: 22 },
    { wch: 16 },
    { wch: 16 },
    { wch: 40 },
    { wch: 26 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Expenses');
  return workbook;
}

export function buildExpensesXlsxBytes(expenses: Expense[]): Uint8Array {
  const workbook = buildExpensesWorkbook(expenses);
  const output = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(output);
}

export function buildExpenseFileName(
  expenses: Expense[],
  scopeLabel: string,
  extension: 'csv' | 'xlsx',
): string {
  const currencies = Array.from(new Set(expenses.map((expense) => expense.currency))).sort();
  const currencyPart = currencies.length === 1 ? `-${currencies[0]}` : currencies.length > 1 ? '-multi-currency' : '';
  const safeScope = scopeLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || todayISO();
  return `my-spents-${safeScope}${currencyPart}.${extension}`;
}

export interface MonthExportScope {
  monthKey: string;
  currency: string;
  label: string;
}

export function monthExportLabel(monthKey: string): string {
  return formatMonthLong(monthKey);
}

export function reportExportLabel(monthKey: string, currency: string): string {
  return `${formatMonthLabel(monthKey, 'long').replace(/\s+/g, '-')}-${currency}`;
}

export function reportPeriodLine(monthKey: string, currency: string): string {
  return `${formatMonthLong(monthKey)} · ${currency}`;
}

export function readableTransactionLine(expense: Expense): string {
  return `${expense.expense_name} · ${formatDateLong(expense.transaction_date)}`;
}
