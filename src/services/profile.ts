import { DEFAULT_CURRENCY } from '@/lib/currencies';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { Profile, ProfileUpdate, ThemePreference } from '@/lib/types';

type Row = Record<string, unknown>;

const THEME_KEYS: ThemePreference[] = ['lavender', 'mist', 'rose'];

function mapProfile(row: Row): Profile {
  const theme = String(row.theme_preference ?? 'lavender') as ThemePreference;
  return {
    id: String(row.id ?? ''),
    full_name: String(row.full_name ?? ''),
    email: String(row.email ?? ''),
    default_currency: String(row.default_currency ?? DEFAULT_CURRENCY).toUpperCase(),
    theme_preference: THEME_KEYS.includes(theme) ? theme : 'lavender',
    notify_daily_reminder: Boolean(row.notify_daily_reminder),
    notify_monthly_summary: Boolean(row.notify_monthly_summary),
    notify_repayment_due: Boolean(row.notify_repayment_due),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  };
}

async function selectProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw error;
  return data ? mapProfile(data as Row) : null;
}

/** Loads the profile. Creates the profile and default categories if they are missing. */
export async function fetchProfileForUser(userId: string): Promise<Profile> {
  let profile: Profile | null = null;
  try {
    profile = await selectProfile(userId);
  } catch (error) {
    throw new Error(
      friendlyError(
        error,
        'Could not load your profile. Check that the database migration has been applied.',
      ),
    );
  }
  if (profile) return profile;

  const { error: setupError } = await supabase.rpc('ensure_user_setup');
  if (setupError) {
    throw new Error(
      friendlyError(
        setupError,
        'Could not prepare your account. Check that the database migration has been applied.',
      ),
    );
  }
  try {
    profile = await selectProfile(userId);
  } catch (error) {
    throw new Error(
      friendlyError(
        error,
        'Could not load your profile. Check that the database migration has been applied.',
      ),
    );
  }
  if (!profile) {
    throw new Error('Your profile could not be found. Please apply the database migration and try again.');
  }
  return profile;
}

export async function updateProfileForUser(userId: string, patch: ProfileUpdate): Promise<Profile> {
  const cleanPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.full_name !== undefined) {
    const name = patch.full_name.trim();
    if (!name) throw new Error('Full name is required.');
    if (name.length > 120) throw new Error('Full name must be 120 characters or less.');
    cleanPatch.full_name = name;
  }
  if (patch.default_currency !== undefined) cleanPatch.default_currency = patch.default_currency.toUpperCase();
  if (patch.theme_preference !== undefined) cleanPatch.theme_preference = patch.theme_preference;
  if (patch.notify_daily_reminder !== undefined) cleanPatch.notify_daily_reminder = patch.notify_daily_reminder;
  if (patch.notify_monthly_summary !== undefined) cleanPatch.notify_monthly_summary = patch.notify_monthly_summary;
  if (patch.notify_repayment_due !== undefined) cleanPatch.notify_repayment_due = patch.notify_repayment_due;

  const { data, error } = await supabase
    .from('profiles')
    .update(cleanPatch)
    .eq('id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(friendlyError(error, 'Could not update your profile. Please try again.'));
  if (!data) throw new Error('Your profile could not be updated. Please try again.');
  return mapProfile(data as Row);
}
