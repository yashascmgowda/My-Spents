import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { sessionStorageAdapter } from './secureStorage';

const rawUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const rawKey = (
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  ''
).trim();

const looksLikeUrl = /^https?:\/\/[^\s/]+$/i.test(rawUrl) && !rawUrl.includes('your-project');
const looksLikeKey = rawKey.length > 20 && !rawKey.includes('your_') && rawKey !== 'placeholder-key';

export const isSupabaseConfigured = looksLikeUrl && looksLikeKey;
export const supabaseUrl = rawUrl;

const PLACEHOLDER_URL = 'https://placeholder.supabase.co';
const PLACEHOLDER_KEY = 'placeholder-key';

export const supabase: SupabaseClient = createClient(
  isSupabaseConfigured ? rawUrl : PLACEHOLDER_URL,
  isSupabaseConfigured ? rawKey : PLACEHOLDER_KEY,
  {
    auth: {
      storage: sessionStorageAdapter,
      autoRefreshToken: true,
      persistSession: true,
      // Web recovery and confirmation links put tokens in the URL.
      detectSessionInUrl: Platform.OS === 'web',
      flowType: 'pkce',
    },
  },
);

if (isSupabaseConfigured && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
