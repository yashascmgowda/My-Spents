import { describe, expect, test } from 'bun:test';
import {
  computeStatus,
  isOverdue,
  lendingStatusTone,
  maxRepaymentAmount,
  repaymentsForRecord,
  sortLendingRecords,
  statusLabel,
  summarizeLending,
  summarizeLendingByCurrency,
  totalRepaidForRecord,
  validateRepayment,
} from '../src/lib/lending';
import { makeLending, makeRepayment } from './helpers';

const pendingInr = makeLending({ id: 'loan-1', original_amount: 1000, outstanding_amount: 600, status: 'partial' });
const repaidInr = makeLending({ id: 'loan-2', original_amount: 500, outstanding_amount: 0, status: 'repaid' });
const partialUsd = makeLending({ id: 'loan-3', original_amount: 100, outstanding_amount: 60, currency: 'USD', status: 'partial' });

const repay400 = makeRepayment({ id: 'r-1', lending_record_id: 'loan-1', amount: 400 });
const repay500 = makeRepayment({ id: 'r-2', lending_record_id: 'loan-2', amount: 500 });
const repay40 = makeRepayment({ id: 'r-3', lending_record_id: 'loan-3', amount: 40 });

describe('lending status', () => {
  test('computes status from original and repaid amounts', () => {
    expect(computeStatus(1000, 0)).toBe('pending');
    expect(computeStatus(1000, 0.004)).toBe('pending');
    expect(computeStatus(1000, 1)).toBe('partial');
    expect(computeStatus(1000, 999)).toBe('partial');
    expect(computeStatus(1000, 999.996)).toBe('repaid');
    expect(computeStatus(1000, 1000)).toBe('repaid');
    expect(computeStatus(0, 0)).toBe('pending');
    expect(computeStatus(100, 200)).toBe('repaid');
  });

  test('labels and tones', () => {
    expect(statusLabel('pending')).toBe('Pending');
    expect(statusLabel('partial')).toBe('Partially repaid');
    expect(statusLabel('repaid')).toBe('Repaid');
    expect(lendingStatusTone('pending')).toBe('warning');
    expect(lendingStatusTone('partial')).toBe('info');
    expect(lendingStatusTone('repaid')).toBe('success');
  });
});

describe('repayment calculations', () => {
  test('sums and filters repayments by lending record, newest first', () => {
    const rows = [
      makeRepayment({ id: 'a', lending_record_id: 'loan-x', amount: 100, repayment_date: '2026-12-01' }),
      makeRepayment({ id: 'b', lending_record_id: 'loan-x', amount: 150, repayment_date: '2026-12-10', created_at: '2026-12-10T12:00:00.000Z' }),
      makeRepayment({ id: 'c', lending_record_id: 'loan-x', amount: 50, repayment_date: '2026-12-10', created_at: '2026-12-10T11:00:00.000Z' }),
      makeRepayment({ id: 'd', lending_record_id: 'loan-y', amount: 999, repayment_date: '2026-12-05' }),
    ];
    const list = repaymentsForRecord(rows, 'loan-x');
    expect(list.map((item) => item.id)).toEqual(['b', 'c', 'a']);
    expect(totalRepaidForRecord(rows, 'loan-x')).toBe(300);
    expect(totalRepaidForRecord(rows, 'missing')).toBe(0);
  });

  test('maximum repayment subtracts earlier repayments', () => {
    const record = { id: 'loan-1', original_amount: 1000 };
    const repayments = [
      makeRepayment({ id: 'r-1', lending_record_id: 'loan-1', amount: 400 }),
      makeRepayment({ id: 'r-2', lending_record_id: 'loan-1', amount: 200 }),
      makeRepayment({ id: 'r-3', lending_record_id: 'other', amount: 500 }),
    ];
    expect(maxRepaymentAmount(record, repayments)).toBe(400);
    expect(maxRepaymentAmount(record, repayments, 'r-1')).toBe(800);
    expect(maxRepaymentAmount(record, repayments, 'r-2')).toBe(600);
    expect(maxRepaymentAmount(record, [makeRepayment({ lending_record_id: 'loan-1', amount: 1000 })])).toBe(0);
  });

  test('validates partial, full and over payments', () => {
    const record = { id: 'loan-1', original_amount: 1000 };
    const repayments = [
      makeRepayment({ id: 'r-1', lending_record_id: 'loan-1', amount: 400 }),
      makeRepayment({ id: 'r-2', lending_record_id: 'loan-1', amount: 300 }),
    ];
    expect(validateRepayment('100', record, repayments)).toEqual({ valid: true, value: 100, error: null });
    expect(validateRepayment('300', record, repayments)).toEqual({ valid: true, value: 300, error: null });
    const over = validateRepayment('300.01', record, repayments);
    expect(over.valid).toBe(false);
    expect(over.error).toContain('remaining balance of 300.00');
    expect(validateRepayment('0', record, repayments).error).toBe('Repayment amount must be greater than zero.');
    expect(validateRepayment('abc', record, repayments).error).toContain('Enter a valid repayment amount');
    expect(validateRepayment('10.999', record, repayments).error).toContain('up to 2 decimal places');
  });

  test('rejects repayments on a fully repaid record, unless editing itself', () => {
    const record = { id: 'loan-1', original_amount: 1000 };
    const paidOff = [makeRepayment({ id: 'r-1', lending_record_id: 'loan-1', amount: 1000 })];
    const blocked = validateRepayment('10', record, paidOff);
    expect(blocked.valid).toBe(false);
    expect(blocked.error).toBe('This record is already fully repaid.');
    const editingSelf = validateRepayment('600', record, paidOff, 'r-1');
    expect(editingSelf).toEqual({ valid: true, value: 600, error: null });
    const editingTooHigh = validateRepayment('1000.01', record, paidOff, 'r-1');
    expect(editingTooHigh.valid).toBe(false);
  });
});

describe('lending summaries keep currencies separate', () => {
  test('per-currency totals, counts and progress', () => {
    const records = [pendingInr, repaidInr, partialUsd];
    const repayments = [repay400, repay500, repay40];
    const inr = summarizeLending(records, repayments, 'INR');
    expect(inr).toEqual({
      currency: 'INR',
      totalLent: 1500,
      totalReceived: 900,
      outstanding: 600,
      totalRepaidCompleted: 500,
      pendingCount: 0,
      partialCount: 1,
      completedCount: 1,
      totalCount: 2,
      progress: 60,
    });
    const usd = summarizeLending(records, repayments, 'USD');
    expect(usd.totalLent).toBe(100);
    expect(usd.totalReceived).toBe(40);
    expect(usd.outstanding).toBe(60);
    expect(usd.totalRepaidCompleted).toBe(0);
    expect(usd.partialCount).toBe(1);
    expect(usd.totalCount).toBe(1);
    expect(usd.progress).toBe(40);
  });

  test('empty records produce a zero summary without NaN', () => {
    const inr = summarizeLending([], [], 'INR');
    expect(inr.totalLent).toBe(0);
    expect(inr.totalReceived).toBe(0);
    expect(inr.outstanding).toBe(0);
    expect(inr.progress).toBe(0);
    expect(inr.totalCount).toBe(0);
    expect(Number.isNaN(inr.progress)).toBe(false);
  });

  test('groups currencies with preferred currency first', () => {
    const records = [pendingInr, repaidInr, partialUsd];
    const repayments = [repay400, repay500, repay40];
    const withUsdFirst = summarizeLendingByCurrency(records, repayments, ['USD', 'INR']);
    expect(withUsdFirst.map((summary) => summary.currency)).toEqual(['USD', 'INR']);
    const withInrFirst = summarizeLendingByCurrency(records, repayments, ['INR']);
    expect(withInrFirst.map((summary) => summary.currency)).toEqual(['INR', 'USD']);
    const empty = summarizeLendingByCurrency([], [], ['INR']);
    expect(empty).toHaveLength(1);
    expect(empty[0].currency).toBe('INR');
    expect(empty[0].totalLent).toBe(0);
  });

  test('outstanding uses stored balance and never goes negative', () => {
    const weird = makeLending({ id: 'loan-9', original_amount: 500, outstanding_amount: -20, status: 'repaid' });
    const summary = summarizeLending([weird], [], 'INR');
    expect(summary.outstanding).toBe(0);
    expect(summary.progress).toBe(0);
  });
});

describe('overdue and ordering', () => {
  test('overdue only for unpaid records past the expected date', () => {
    const base = { status: 'pending' as const, outstanding_amount: 100 } as const;
    expect(isOverdue({ ...base, expected_repayment_date: '2026-12-19' }, '2026-12-20')).toBe(true);
    expect(isOverdue({ ...base, expected_repayment_date: '2026-12-20' }, '2026-12-20')).toBe(false);
    expect(isOverdue({ ...base, expected_repayment_date: '2026-12-25' }, '2026-12-20')).toBe(false);
    expect(isOverdue({ ...base, status: 'repaid', expected_repayment_date: '2026-12-01' }, '2026-12-20')).toBe(false);
    expect(isOverdue({ ...base, outstanding_amount: 0, expected_repayment_date: '2026-12-01' }, '2026-12-20')).toBe(false);
    expect(isOverdue({ ...base, expected_repayment_date: null }, '2026-12-20')).toBe(false);
  });

  test('sorts by lent date then creation time, newest first', () => {
    const older = makeLending({ id: 'old', lent_date: '2026-11-01' });
    const newerA = makeLending({ id: 'new-a', lent_date: '2026-12-05' });
    const newerB = makeLending({ id: 'new-b', lent_date: '2026-12-05', created_at: '2026-12-05T23:59:00.000Z' });
    const newerA2 = makeLending({ id: 'new-a2', lent_date: '2026-12-05', created_at: '2026-12-05T08:00:00.000Z' });
    const sorted = sortLendingRecords([older, newerA, newerB, newerA2]);
    expect(sorted[0].id).toBe('new-b');
    expect(sorted[sorted.length - 1].id).toBe('old');
    expect(sorted.slice(0, 3).every((row) => row.lent_date === '2026-12-05')).toBe(true);
  });
});
