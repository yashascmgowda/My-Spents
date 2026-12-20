import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

/**
 * Returns the URL Supabase should send the user back to after an email link.
 * Add these URLs to Authentication -> URL Configuration -> Redirect URLs.
 */
export function getRedirectUrl(path = ''): string {
  const cleanPath = path.replace(/^\/+/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    return cleanPath ? `${window.location.origin}/${cleanPath}` : window.location.origin;
  }
  return Linking.createURL(cleanPath);
}

export function isValidEmail(email: string): boolean {
  const value = email.trim();
  if (value.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

export interface PasswordCheck {
  valid: boolean;
  message: string | null;
  checks: {
    length: boolean;
    letter: boolean;
    number: boolean;
  };
}

export function checkPassword(password: string): PasswordCheck {
  const checks = {
    length: password.length >= 8,
    letter: /[A-Za-z]/.test(password),
    number: /\d/.test(password),
  };
  if (!password) return { valid: false, message: 'Password is required.', checks };
  if (!checks.length) return { valid: false, message: 'Use at least 8 characters.', checks };
  if (!checks.letter || !checks.number) {
    return { valid: false, message: 'Use at least one letter and one number.', checks };
  }
  return { valid: true, message: null, checks };
}
