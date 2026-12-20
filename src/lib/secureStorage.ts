import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { SupportedStorage } from '@supabase/supabase-js';

const CHUNK_SIZE = 1500;
const KEYCHAIN_SERVICE = 'myspents.auth';
const RECOVERY_KEY = 'myspents.pending-recovery';

async function secureGet(key: string): Promise<string | null> {
  return SecureStore.getItemAsync(key, { keychainService: KEYCHAIN_SERVICE });
}

async function secureSet(key: string, value: string): Promise<void> {
  await SecureStore.setItemAsync(key, value, { keychainService: KEYCHAIN_SERVICE });
}

async function secureDelete(key: string): Promise<void> {
  await SecureStore.deleteItemAsync(key, { keychainService: KEYCHAIN_SERVICE });
}

/**
 * Native session storage. Supabase sessions can be larger than the iOS
 * SecureStore value limit, so values are split into small encrypted chunks.
 * If the app stops halfway through a write, the old chunk count still points
 * to a complete session.
 */
const nativeSecureStorage: SupportedStorage = {
  async getItem(key: string): Promise<string | null> {
    try {
      const countRaw = await secureGet(`${key}.chunks`);
      if (!countRaw) return null;
      const count = Number.parseInt(countRaw, 10);
      if (!Number.isFinite(count) || count < 1 || count > 200) return null;
      const parts: string[] = [];
      for (let i = 0; i < count; i += 1) {
        const part = await secureGet(`${key}.${i}`);
        if (part == null) return null;
        parts.push(part);
      }
      return parts.join('');
    } catch {
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    let previousCount = 0;
    try {
      const previousRaw = await secureGet(`${key}.chunks`);
      previousCount = Number.parseInt(previousRaw ?? '0', 10) || 0;
    } catch {
      previousCount = 0;
    }
    const chunks: string[] = [];
    for (let i = 0; i < value.length; i += CHUNK_SIZE) {
      chunks.push(value.slice(i, i + CHUNK_SIZE));
    }
    if (chunks.length === 0) chunks.push('');
    if (chunks.length > 200) {
      throw new Error('Session is too large to store securely.');
    }
    for (let i = 0; i < chunks.length; i += 1) {
      await secureSet(`${key}.${i}`, chunks[i]);
    }
    await secureSet(`${key}.chunks`, String(chunks.length));
    for (let i = chunks.length; i < previousCount; i += 1) {
      await secureDelete(`${key}.${i}`).catch(() => undefined);
    }
  },

  async removeItem(key: string): Promise<void> {
    try {
      const previousRaw = await secureGet(`${key}.chunks`);
      const count = Number.parseInt(previousRaw ?? '0', 10) || 0;
      await secureDelete(`${key}.chunks`);
      for (let i = 0; i < Math.min(Math.max(count, 0), 200); i += 1) {
        await secureDelete(`${key}.${i}`);
      }
    } catch {
      // Removing an absent key is not an error.
    }
  },
};

/** On web there is no SecureStore. AsyncStorage persists to localStorage. */
const webStorage: SupportedStorage = {
  getItem: (key: string) => AsyncStorage.getItem(key),
  setItem: (key: string, value: string) => AsyncStorage.setItem(key, value),
  removeItem: (key: string) => AsyncStorage.removeItem(key),
};

export const sessionStorageAdapter: SupportedStorage =
  Platform.OS === 'web' ? webStorage : nativeSecureStorage;

interface PendingRecovery {
  email: string;
  requestedAt: number;
}

/** Remembers which email asked for a reset so the deep link can be classified. */
export async function markPendingRecovery(email: string): Promise<void> {
  const payload: PendingRecovery = { email: email.trim().toLowerCase(), requestedAt: Date.now() };
  try {
    await AsyncStorage.setItem(RECOVERY_KEY, JSON.stringify(payload));
  } catch {
    // Non-critical hint. The web flow uses Supabase's PASSWORD_RECOVERY event.
  }
}

export async function clearPendingRecovery(): Promise<void> {
  try {
    await AsyncStorage.removeItem(RECOVERY_KEY);
  } catch {
    // Ignore storage cleanup errors.
  }
}

export async function isPendingRecoveryEmail(email?: string | null): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(RECOVERY_KEY);
    if (!raw) return false;
    const payload = JSON.parse(raw) as PendingRecovery;
    if (!payload || typeof payload.email !== 'string' || typeof payload.requestedAt !== 'number') return false;
    // Reset links are short-lived. Ignore stale hints older than 2 hours.
    if (Date.now() - payload.requestedAt > 2 * 60 * 60 * 1000) {
      await AsyncStorage.removeItem(RECOVERY_KEY);
      return false;
    }
    if (email && payload.email !== email.trim().toLowerCase()) return false;
    return true;
  } catch {
    return false;
  }
}
