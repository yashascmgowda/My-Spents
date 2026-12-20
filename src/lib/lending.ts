import { roundMoney, validateAmount } from './format';
import type { LendingDirection, LendingRecord, LendingStatus, Repayment } from './types';

export interface LendingSummary {
  currency: string;
  totalLent: number;
  totalReceived: number;
  outstanding: number;
  totalRepaidCompleted: number;
  pendingCount: number;
  partialCount: number;
  completedCount: number;
  totalCount: number;
  progress: number;
}

function amountOf(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? roundMoney(n) : 0;
}

export function statusLabel(status: LendingStatus): string {
  switch (status) {
    case 'repaid':
      return 'Repaid';
    case 'partial':
      return 'Partially repaid';
    default:
      return 'Pending';
  }
}

export function computeStatus(original: number, repaid: number): LendingStatus {
  const o = amountOf(original);
  const r = amountOf(repaid);
  if (o > 0 && r >= o - 0.004) return 'repaid';
  if (r > 0) return 'partial';
  return 'pending';
}

export function repaymentsForRecord(repayments: Repayment[], lendingRecordId: string): Repayment[] {
  return repayments
    .filter((repayment) => repayment.lending_record_id === lendingRecordId)
    .sort((a, b) => {
      if (a.repayment_date !== b.repayment_date) return a.repayment_date < b.repayment_date ? 1 : -1;
      return a.created_at < b.created_at ? 1 : -1;
    });
}

export function totalRepaidForRecord(repayments: Repayment[], lendingRecordId: string): number {
  return roundMoney(
    repayments
      .filter((repayment) => repayment.lending_record_id === lendingRecordId)
      .reduce((sum, repayment) => sum + amountOf(repayment.amount), 0),
  );
}

/**
 * The most a repayment can be when recording or editing it.
 * Editing excludes the repayment's current value before applying the limit.
 */
export function maxRepaymentAmount(
  record: Pick<LendingRecord, 'id' | 'original_amount'>,
  repayments: Repayment[],
  excludeRepaymentId?: string | null,
): number {
  const paidOthers = repayments
    .filter(
      (repayment) =>
        repayment.lending_record_id === record.id &&
        (!excludeRepaymentId || repayment.id !== excludeRepaymentId),
    )
    .reduce((sum, repayment) => sum + amountOf(repayment.amount), 0);
  return Math.max(0, roundMoney(amountOf(record.original_amount) - paidOthers));
}

export interface RepaymentValidation {
  valid: boolean;
  value: number | null;
  error: string | null;
}

export function validateRepayment(
  raw: string | number,
  record: Pick<LendingRecord, 'id' | 'original_amount'>,
  repayments: Repayment[],
  excludeRepaymentId?: string | null,
): RepaymentValidation {
  const base = validateAmount(raw, 'Repayment amount');
  if (!base.valid) return { valid: false, value: null, error: base.error };
  const remaining = maxRepaymentAmount(record, repayments, excludeRepaymentId);
  if (remaining <= 0) {
    return { valid: false, value: null, error: 'This record is already fully repaid.' };
  }
  if ((base.value ?? 0) - remaining > 0.004) {
    return {
      valid: false,
      value: null,
      error: `The repayment cannot be more than the remaining balance of ${remaining.toFixed(2)}.`,
    };
  }
  return { valid: true, value: base.value, error: null };
}

export function summarizeLendingByCurrency(
  records: LendingRecord[],
  repayments: Repayment[],
  currencies?: string[] | null,
  direction?: LendingDirection,
): LendingSummary[] {
  const codes = new Set<string>();
  for (const record of records) codes.add((record.currency || 'INR').toUpperCase());
  if (codes.size === 0) codes.add((currencies?.[0] || 'INR').toUpperCase());
  const ordered = Array.from(codes).sort((a, b) => {
    const pref = (currencies?.[0] || 'INR').toUpperCase();
    if (a === pref && b !== pref) return -1;
    if (b === pref && a !== pref) return 1;
    return a.localeCompare(b);
  });
  return ordered.map((currency) => summarizeLending(records, repayments, currency, direction));
}

export function summarizeLending(
  records: LendingRecord[],
  repayments: Repayment[],
  currency: string,
  direction?: LendingDirection,
): LendingSummary {
  const code = currency.toUpperCase();
  const matchingRecords = records.filter((record) => {
    if ((record.currency || 'INR').toUpperCase() !== code) return false;
    if (direction && (record.direction || 'lent') !== direction) return false;
    return true;
  });
  const recordIds = new Set(matchingRecords.map((record) => record.id));
  const matchingRepayments = repayments.filter((repayment) => recordIds.has(repayment.lending_record_id));

  const totalLent = roundMoney(matchingRecords.reduce((sum, record) => sum + amountOf(record.original_amount), 0));
  const totalReceived = roundMoney(matchingRepayments.reduce((sum, repayment) => sum + amountOf(repayment.amount), 0));
  // Repaid completed is the value of loans that are fully closed.
  const totalRepaidCompleted = roundMoney(
    matchingRecords
      .filter((record) => record.status === 'repaid')
      .reduce((sum, record) => sum + amountOf(record.original_amount), 0),
  );
  const outstanding = roundMoney(
    matchingRecords.reduce((sum, record) => {
      const computed = amountOf(record.original_amount) - totalRepaidForRecord(repayments, record.id);
      const value = Number.isFinite(Number(record.outstanding_amount))
        ? amountOf(record.outstanding_amount)
        : computed;
      return sum + Math.max(0, value);
    }, 0),
  );

  return {
    currency: code,
    totalLent,
    totalReceived,
    outstanding,
    totalRepaidCompleted,
    pendingCount: matchingRecords.filter((record) => record.status === 'pending').length,
    partialCount: matchingRecords.filter((record) => record.status === 'partial').length,
    completedCount: matchingRecords.filter((record) => record.status === 'repaid').length,
    totalCount: matchingRecords.length,
    progress: totalLent > 0 ? Math.min(100, Math.max(0, (totalReceived / totalLent) * 100)) : 0,
  };
}

export function isOverdue(record: Pick<LendingRecord, 'status' | 'expected_repayment_date' | 'outstanding_amount'>, todayISO: string): boolean {
  if (!record.expected_repayment_date || record.status === 'repaid') return false;
  if (amountOf(record.outstanding_amount) <= 0) return false;
  return record.expected_repayment_date < todayISO;
}

export function sortLendingRecords(records: LendingRecord[]): LendingRecord[] {
  return [...records].sort((a, b) => {
    if (a.lent_date !== b.lent_date) return a.lent_date < b.lent_date ? 1 : -1;
    return a.created_at < b.created_at ? 1 : -1;
  });
}

export function lendingStatusTone(status: LendingStatus): 'warning' | 'info' | 'success' {
  if (status === 'repaid') return 'success';
  if (status === 'partial') return 'info';
  return 'warning';
}
