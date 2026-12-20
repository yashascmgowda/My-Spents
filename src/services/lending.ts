import { getCurrency, isSupportedCurrency } from '@/lib/currencies';
import { isISODate, todayISO } from '@/lib/dates';
import { friendlyError } from '@/lib/errors';
import { MAX_AMOUNT, roundMoney } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import {
  LENDING_STATUSES,
  type LendingInput,
  type LendingRecord,
  type LendingStatus,
  type Repayment,
  type RepaymentInput,
} from '@/lib/types';

type Row = Record<string, unknown>;

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function number(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? roundMoney(n) : 0;
}

function mapLending(row: Row): LendingRecord {
  const status = text(row.status, 'pending') as LendingStatus;
      return {
    id: text(row.id),
    user_id: text(row.user_id),
    direction: text(row.direction, 'lent') === 'borrowed' ? 'borrowed' : 'lent',
    person_name: text(row.person_name, 'Unknown'),
    original_amount: number(row.original_amount),
    outstanding_amount: number(row.outstanding_amount),
    currency: text(row.currency, 'INR').toUpperCase(),
    lent_date: text(row.lent_date),
    expected_repayment_date: text(row.expected_repayment_date) || null,
    description: text(row.description) || null,
    status: LENDING_STATUSES.includes(status) ? status : 'pending',
    created_at: text(row.created_at),
    updated_at: text(row.updated_at),
  };
}

function mapRepayment(row: Row): Repayment {
  return {
    id: text(row.id),
    user_id: text(row.user_id),
    lending_record_id: text(row.lending_record_id),
    amount: number(row.amount),
    repayment_date: text(row.repayment_date),
    description: text(row.description) || null,
    created_at: text(row.created_at),
    updated_at: text(row.updated_at),
  };
}

export function validateLendingInput(input: LendingInput): string | null {
  const name = (input.person_name || '').trim();
  if (!name) return "Person's name is required.";
  if (name.length > 120) return "Person's name must be 120 characters or less.";
  const amount = Number(input.original_amount);
  if (!Number.isFinite(amount) || amount <= 0) return 'Amount must be greater than zero.';
  if (amount > MAX_AMOUNT) return 'Amount is too large.';
  if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
    return 'Enter an amount with up to 2 decimal places.';
  }
  if (!isSupportedCurrency(input.currency)) return 'Choose a supported currency.';
  if (!isISODate(input.lent_date)) return 'Choose a valid lending date.';
  if (input.lent_date > todayISO()) return 'The lending date cannot be in the future.';
  if (input.expected_repayment_date) {
    if (!isISODate(input.expected_repayment_date)) return 'Choose a valid expected repayment date.';
    if (input.expected_repayment_date < input.lent_date) {
      return 'Expected repayment date cannot be before the lending date.';
    }
  }
  if (input.description && input.description.length > 500) return 'Notes must be 500 characters or less.';
  return null;
}

export function validateRepaymentInput(input: RepaymentInput): string | null {
  if (!input.lending_record_id) return 'Lending record is missing.';
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) return 'Repayment amount must be greater than zero.';
  if (amount > MAX_AMOUNT) return 'Repayment amount is too large.';
  if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
    return 'Enter an amount with up to 2 decimal places.';
  }
  if (!isISODate(input.repayment_date)) return 'Choose a valid repayment date.';
  if (input.repayment_date > todayISO()) return 'The repayment date cannot be in the future.';
  if (input.description && input.description.length > 500) return 'Notes must be 500 characters or less.';
  return null;
}

export async function fetchLendingRecords(userId: string): Promise<LendingRecord[]> {
  const { data, error } = await supabase
    .from('lending_records')
    .select('*')
    .eq('user_id', userId)
    .order('lent_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw new Error(friendlyError(error, 'Could not load lending records.'));
  return (data ?? []).map((row) => mapLending(row as Row));
}

export async function fetchRepayments(userId: string): Promise<Repayment[]> {
  const { data, error } = await supabase
    .from('repayments')
    .select('*')
    .eq('user_id', userId)
    .order('repayment_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw new Error(friendlyError(error, 'Could not load repayments.'));
  return (data ?? []).map((row) => mapRepayment(row as Row));
}

export async function createLending(userId: string, input: LendingInput): Promise<LendingRecord> {
  const validation = validateLendingInput(input);
  if (validation) throw new Error(validation);
  const { data, error } = await supabase
    .from('lending_records')
    .insert({
      user_id: userId,
      direction: input.direction === 'borrowed' ? 'borrowed' : 'lent',
      person_name: input.person_name.trim(),
      original_amount: roundMoney(Number(input.original_amount)),
      currency: getCurrency(input.currency).code,
      lent_date: input.lent_date,
      expected_repayment_date: input.expected_repayment_date || null,
      description: input.description?.trim() ? input.description.trim() : null,
    })
    .select('*')
    .single();
  if (error) throw new Error(friendlyError(error, 'Could not save the lending record. Please try again.'));
  if (!data) throw new Error('Could not save the lending record. Please try again.');
  return mapLending(data as Row);
}

export async function updateLending(userId: string, id: string, input: LendingInput): Promise<LendingRecord> {
  const validation = validateLendingInput(input);
  if (validation) throw new Error(validation);
  const { data, error } = await supabase
    .from('lending_records')
    .update({
      direction: input.direction === 'borrowed' ? 'borrowed' : 'lent',
      person_name: input.person_name.trim(),
      original_amount: roundMoney(Number(input.original_amount)),
      currency: getCurrency(input.currency).code,
      lent_date: input.lent_date,
      expected_repayment_date: input.expected_repayment_date || null,
      description: input.description?.trim() ? input.description.trim() : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(friendlyError(error, 'Could not update the lending record. Please try again.'));
  if (!data) throw new Error('This lending record no longer exists. It may have been deleted.');
  return mapLending(data as Row);
}

export async function deleteLending(userId: string, id: string): Promise<void> {
  const { data, error } = await supabase
    .from('lending_records')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
    .select('id');
  if (error) throw new Error(friendlyError(error, 'Could not delete the lending record. Please try again.'));
  if (!data || data.length === 0) throw new Error('This lending record no longer exists.');
}

export async function createRepayment(userId: string, input: RepaymentInput): Promise<Repayment> {
  const validation = validateRepaymentInput(input);
  if (validation) throw new Error(validation);
  const { data, error } = await supabase
    .from('repayments')
    .insert({
      user_id: userId,
      lending_record_id: input.lending_record_id,
      amount: roundMoney(Number(input.amount)),
      repayment_date: input.repayment_date,
      description: input.description?.trim() ? input.description.trim() : null,
    })
    .select('*')
    .single();
  if (error) throw new Error(friendlyError(error, 'Could not record the repayment. Please try again.'));
  if (!data) throw new Error('Could not record the repayment. Please try again.');
  return mapRepayment(data as Row);
}

export async function updateRepayment(
  userId: string,
  id: string,
  input: Pick<RepaymentInput, 'amount' | 'repayment_date' | 'description'>,
): Promise<Repayment> {
  const validation = validateRepaymentInput({ ...input, lending_record_id: 'existing' });
  if (validation) throw new Error(validation);
  const { data, error } = await supabase
    .from('repayments')
    .update({
      amount: roundMoney(Number(input.amount)),
      repayment_date: input.repayment_date,
      description: input.description?.trim() ? input.description.trim() : null,
    })
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(friendlyError(error, 'Could not update the repayment. Please try again.'));
  if (!data) throw new Error('This repayment no longer exists. It may have been deleted.');
  return mapRepayment(data as Row);
}

export async function deleteRepayment(userId: string, id: string): Promise<void> {
  const { data, error } = await supabase
    .from('repayments')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
    .select('id');
  if (error) throw new Error(friendlyError(error, 'Could not delete the repayment. Please try again.'));
  if (!data || data.length === 0) throw new Error('This repayment no longer exists.');
}
