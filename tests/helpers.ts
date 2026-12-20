import type { Expense, LendingRecord, Repayment } from '../src/lib/types';

let sequence = 0;

export function makeExpense(overrides: Partial<Expense> = {}): Expense {
  sequence += 1;
  const n = String(sequence).padStart(2, '0');
  const date = overrides.transaction_date ?? '2026-12-10';
  return {
    id: `expense-${sequence}`,
    user_id: 'user-a',
    expense_name: `Expense ${sequence}`,
    amount: 100,
    category: 'Food & Dining',
    transaction_date: date,
    currency: 'INR',
    payment_method: 'UPI',
    description: null,
    created_at: `${date}T10:00:${n.slice(-2)}.000Z`,
    updated_at: `${date}T10:00:${n.slice(-2)}.000Z`,
    ...overrides,
  };
}

export function makeLending(overrides: Partial<LendingRecord> = {}): LendingRecord {
  sequence += 1;
  const n = String(sequence).padStart(2, '0');
  const date = overrides.lent_date ?? '2026-12-01';
  return {
    id: `lending-${sequence}`,
    user_id: 'user-a',
    direction: 'lent',
    person_name: `Person ${sequence}`,
    original_amount: 1000,
    outstanding_amount: 1000,
    currency: 'INR',
    lent_date: date,
    expected_repayment_date: null,
    description: null,
    status: 'pending',
    created_at: `${date}T09:00:${n.slice(-2)}.000Z`,
    updated_at: `${date}T09:00:${n.slice(-2)}.000Z`,
    ...overrides,
  };
}

export function makeRepayment(overrides: Partial<Repayment> = {}): Repayment {
  sequence += 1;
  const n = String(sequence).padStart(2, '0');
  const date = overrides.repayment_date ?? '2026-12-05';
  return {
    id: `repayment-${sequence}`,
    user_id: 'user-a',
    lending_record_id: 'lending-1',
    amount: 400,
    repayment_date: date,
    description: null,
    created_at: `${date}T11:00:${n.slice(-2)}.000Z`,
    updated_at: `${date}T11:00:${n.slice(-2)}.000Z`,
    ...overrides,
  };
}
