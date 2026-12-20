export const PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Credit Card',
  'Debit Card',
  'Net Banking',
  'Bank Transfer',
  'Other',
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const LENDING_STATUSES = ['pending', 'partial', 'repaid'] as const;
export type LendingStatus = (typeof LENDING_STATUSES)[number];

export const LENDING_DIRECTIONS = ['lent', 'borrowed'] as const;
export type LendingDirection = (typeof LENDING_DIRECTIONS)[number];

export type ThemePreference = 'lavender' | 'mist' | 'rose';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  default_currency: string;
  theme_preference: ThemePreference;
  notify_daily_reminder: boolean;
  notify_monthly_summary: boolean;
  notify_repayment_due: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProfileUpdate {
  full_name?: string;
  default_currency?: string;
  theme_preference?: ThemePreference;
  notify_daily_reminder?: boolean;
  notify_monthly_summary?: boolean;
  notify_repayment_due?: boolean;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  icon: string;
  color: string;
  is_default: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Expense {
  id: string;
  user_id: string;
  expense_name: string;
  amount: number;
  category: string;
  transaction_date: string;
  currency: string;
  payment_method: PaymentMethod;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExpenseInput {
  expense_name: string;
  amount: number;
  category: string;
  transaction_date: string;
  currency: string;
  payment_method: PaymentMethod;
  description: string | null;
}

export interface LendingRecord {
  id: string;
  user_id: string;
  direction: LendingDirection;
  person_name: string;
  original_amount: number;
  outstanding_amount: number;
  currency: string;
  lent_date: string;
  expected_repayment_date: string | null;
  description: string | null;
  status: LendingStatus;
  created_at: string;
  updated_at: string;
}

export interface LendingInput {
  direction: LendingDirection;
  person_name: string;
  original_amount: number;
  currency: string;
  lent_date: string;
  expected_repayment_date: string | null;
  description: string | null;
}

export interface Repayment {
  id: string;
  user_id: string;
  lending_record_id: string;
  amount: number;
  repayment_date: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface RepaymentInput {
  lending_record_id: string;
  amount: number;
  repayment_date: string;
  description: string | null;
}

export interface CategoryInput {
  name: string;
  icon: string;
  color: string;
}
