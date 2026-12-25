import { AuthError, PostgrestError } from '@supabase/supabase-js';

function textOf(error: unknown): string {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && 'message' in error) return String((error as { message: unknown }).message ?? '');
  return '';
}

export function isNetworkError(error: unknown): boolean {
  const message = textOf(error).toLowerCase();
  return (
    message.includes('network request failed') ||
    message.includes('failed to fetch') ||
    message.includes('networkerror') ||
    message.includes('load failed') ||
    message.includes('timeout') ||
    message.includes('offline')
  );
}

export function friendlyError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (!error) return fallback;
  if (isNetworkError(error)) {
    return 'Cannot reach the server. Check your internet connection and try again.';
  }
  const message = textOf(error);
  const lower = message.toLowerCase();

  // Auth messages
  if (error instanceof AuthError || lower.includes('invalid login credentials')) {
    if (lower.includes('invalid login credentials')) return 'The email or password is not correct.';
    if (lower.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox for the link.';
    if (lower.includes('user already registered') || lower.includes('already been registered')) {
      return 'An account with this email already exists. Try logging in instead.';
    }
    if (lower.includes('password should be at least') || lower.includes('password is too short')) {
      return 'Use a password with at least 8 characters.';
    }
    if (lower.includes('unable to validate email') || lower.includes('invalid email')) {
      return 'Enter a valid email address.';
    }
    if (lower.includes('for security purposes') || lower.includes('rate limit') || lower.includes('too many')) {
      return 'Too many attempts. Please wait a minute and try again.';
    }
    if (lower.includes('same password') || lower.includes('different from the old password')) {
      return 'Choose a new password that is different from the current one.';
    }
    if (lower.includes('session') && (lower.includes('missing') || lower.includes('expired') || lower.includes('invalid'))) {
      return 'Your session has expired. Please log in again.';
    }
    if (lower.includes('email address not authorized') || lower.includes('sending confirmation email')) {
      return 'We could not send the email right now. Please try again later.';
    }
    if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
      return 'Google login is not set up yet. Use email and password for now.';
    }
  }

  // Database messages
  if (lower.includes('duplicate key') || lower.includes('unique constraint')) {
    if (lower.includes('categories')) return 'A category with this name already exists.';
    return 'This record already exists.';
  }
  if (lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'You do not have access to this record.';
  }
  if (lower.includes("'direction' column") || lower.includes('direction column') || lower.includes('column "direction"')) {
    return 'Database setup is required: open Supabase SQL Editor, paste the migration, and run it once. Then try again.';
  }
  if (lower.includes('jwt') && (lower.includes('expired') || lower.includes('invalid'))) {
    return 'Your session has expired. Please log in again.';
  }
  if (lower.includes('invalid input syntax') || lower.includes('violates check constraint') || lower.includes('violates not-null')) {
    return 'Some details are not valid. Please check the form and try again.';
  }

  // User-facing messages raised by database functions
  if (
    lower.includes('category not found') ||
    lower.includes('category with this name') ||
    lower.includes('default categories cannot be deleted') ||
    lower.includes('used by transactions') ||
    lower.includes('repayment') ||
    lower.includes('amount lent') ||
    lower.includes('lending record') ||
    lower.includes('category name')
  ) {
    return message;
  }

  return message && message.length < 180 ? message : fallback;
}

export function dbErrorMessage(error: PostgrestError | null | undefined, fallback: string): string {
  if (!error) return fallback;
  return friendlyError(error, fallback);
}

export function logError(scope: string, error: unknown): void {
  if (__DEV__) {
    // Keep console output short and avoid logging user financial data.
    console.warn(`[My Spents] ${scope}:`, textOf(error) || error);
  }
}
