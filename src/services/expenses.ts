import { getCurrency, isSupportedCurrency } from '@/lib/currencies';
import { isISODate, todayISO } from '@/lib/dates';
import { friendlyError } from '@/lib/errors';
import { MAX_AMOUNT, roundMoney } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { PAYMENT_METHODS, type Expense, type ExpenseInput, type PaymentMethod } from '@/lib/types';

type Row = Record<string, unknown>;

function numberValue(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? roundMoney(n) : 0;
}

function textValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function mapExpense(row: Row): Expense {
  const method = textValue(row.payment_method, 'Other') as PaymentMethod;
  return {
    id: textValue(row.id),
    user_id: textValue(row.user_id),
    expense_name: textValue(row.expense_name, 'Expense'),
    amount: numberValue(row.amount),
    category: textValue(row.category, 'Other'),
    transaction_date: textValue(row.transaction_date),
    currency: textValue(row.currency, 'INR').toUpperCase(),
    payment_method: PAYMENT_METHODS.includes(method) ? method : 'Other',
    description: typeof row.description === 'string' && row.description.length > 0 ? row.description : null,
    created_at: textValue(row.created_at),
    updated_at: textValue(row.updated_at),
  };
}

export function validateExpenseInput(input: ExpenseInput): string | null {
  const name = (input.expense_name || '').trim();
  if (!name) return 'Expense name is required.';
  if (name.length > 120) return 'Expense name must be 120 characters or less.';
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) return 'Amount must be greater than zero.';
  if (amount > MAX_AMOUNT) return 'Amount is too large.';
  if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
    return 'Enter an amount with up to 2 decimal places.';
  }
  if (!input.category || !input.category.trim()) return 'Choose a category.';
  if (input.category.trim().length > 40) return 'Category must be 40 characters or less.';
  if (!isISODate(input.transaction_date)) return 'Choose a valid date.';
  if (input.transaction_date > todayISO()) return 'The date cannot be in the future.';
  if (!isSupportedCurrency(input.currency)) return 'Choose a supported currency.';
  if (!PAYMENT_METHODS.includes(input.payment_method)) return 'Choose a payment method.';
  if (input.description && input.description.length > 500) {
    return 'Notes must be 500 characters or less.';
  }
  return null;
}

function toPayload(input: ExpenseInput) {
  return {
    expense_name: input.expense_name.trim(),
    amount: roundMoney(Number(input.amount)),
    category: input.category.trim(),
    transaction_date: input.transaction_date,
    currency: getCurrency(input.currency).code,
    payment_method: input.payment_method,
    description: input.description?.trim() ? input.description.trim() : null,
  };
}

export async function fetchExpenses(userId: string): Promise<Expense[]> {
  const { data, error } = await supabase
    .from('expenses')
    .select('*')
    .eq('user_id', userId)
    .order('transaction_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw new Error(friendlyError(error, 'Could not load your transactions.'));
  return (data ?? []).map((row) => mapExpense(row as Row));
}

export async function createExpense(userId: string, input: ExpenseInput): Promise<Expense> {
  const validation = validateExpenseInput(input);
  if (validation) throw new Error(validation);
  const { data, error } = await supabase
    .from('expenses')
    .insert({ ...toPayload(input), user_id: userId })
    .select('*')
    .single();
  if (error) throw new Error(friendlyError(error, 'Could not save the expense. Please try again.'));
  if (!data) throw new Error('Could not save the expense. Please try again.');
  return mapExpense(data as Row);
}

export async function updateExpense(userId: string, id: string, input: ExpenseInput): Promise<Expense> {
  const validation = validateExpenseInput(input);
  if (validation) throw new Error(validation);
  const { data, error } = await supabase
    .from('expenses')
    .update({ ...toPayload(input), updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(friendlyError(error, 'Could not update the expense. Please try again.'));
  if (!data) throw new Error('This expense no longer exists. It may have been deleted.');
  return mapExpense(data as Row);
}

export async function deleteExpense(userId: string, id: string): Promise<void> {
  const { data, error } = await supabase
    .from('expenses')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
    .select('id');
  if (error) throw new Error(friendlyError(error, 'Could not delete the expense. Please try again.'));
  if (!data || data.length === 0) throw new Error('This expense no longer exists. It may have already been deleted.');
}
