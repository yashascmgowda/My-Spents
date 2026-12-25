import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Platform } from 'react-native';

// Native Google Sign-In is only available on Android/iOS builds. Keep the require
// guarded so web bundles never load the native module.
const NativeGoogleSignIn: any =
  Platform.OS === 'web' ? null : require('@react-native-google-signin/google-signin');
import { useQueryClient } from '@tanstack/react-query';
import { friendlyError, logError } from '@/lib/errors';
import { getRedirectUrl, isValidEmail } from '@/lib/redirects';
import {
  clearPendingRecovery,
  isPendingRecoveryEmail,
  markPendingRecovery,
} from '@/lib/secureStorage';
import { supabase } from '@/lib/supabase';
import { fetchProfileForUser, updateProfileForUser } from '@/services/profile';
import type { Profile, ProfileUpdate } from '@/lib/types';

interface SignUpResult {
  needsEmailConfirmation: boolean;
}

interface AuthContextValue {
  session: Session | null;
  user: Session['user'] | null;
  profile: Profile | null;
  initializing: boolean;
  profileLoading: boolean;
  profileError: string | null;
  recoveryMode: boolean;
  recoveryError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signUp: (fullName: string, email: string, password: string) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  resendConfirmation: (email: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  updateProfile: (patch: ProfileUpdate) => Promise<Profile>;
  refreshProfile: () => void;
  clearRecoveryState: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function parseUrlParams(url: string): Record<string, string> {
  const all: Record<string, string> = {};
  const addPairs = (source: string) => {
    for (const pair of source.split('&')) {
      if (!pair) continue;
      const [rawKey, rawValue = ''] = pair.split('=');
      try {
        all[decodeURIComponent(rawKey)] = decodeURIComponent(rawValue.replace(/\+/g, ' '));
      } catch {
        all[rawKey] = rawValue;
      }
    }
  };
  try {
    const parsed = Linking.parse(url);
    const query = parsed.queryParams ?? {};
    for (const [key, value] of Object.entries(query)) {
      if (value == null) continue;
      all[key] = Array.isArray(value) ? String(value[0]) : String(value);
    }
  } catch {
    // Fall through to manual parsing below.
  }
  const queryStart = url.indexOf('?');
  if (queryStart !== -1) {
    const queryEnd = url.indexOf('#', queryStart);
    addPairs(url.slice(queryStart + 1, queryEnd === -1 ? undefined : queryEnd));
  }
  const hashStart = url.indexOf('#');
  if (hashStart !== -1) {
    addPairs(url.slice(hashStart + 1));
  }
  return all;
}

function webUrlError(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
  const hashParams = new URLSearchParams(hash);
  const description = params.get('error_description') || hashParams.get('error_description');
  const code = params.get('error_code') || hashParams.get('error_code');
  if (description) return description.replace(/\+/g, ' ');
  if (code) return 'This link is invalid or has expired. Please request a new one.';
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileReloadKey, setProfileReloadKey] = useState(0);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(() => webUrlError());

  const sessionRef = useRef<Session | null>(null);
  const lastUserIdRef = useRef<string | null>(null);

  const applySession = useCallback(
    (next: Session | null) => {
      const nextUserId = next?.user?.id ?? null;
      if (nextUserId !== lastUserIdRef.current) {
        lastUserIdRef.current = nextUserId;
        // Never let a previous account's cached records appear for another account.
        queryClient.clear();
        setProfile(null);
        setProfileError(null);
      }
      sessionRef.current = next;
      setSession(next);
    },
    [queryClient],
  );

  // Load the saved session once and subscribe to auth changes.
  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) logError('getSession', error);
        applySession(data.session ?? null);
        setInitializing(false);
      })
      .catch((error) => {
        if (!active) return;
        logError('getSession', error);
        setInitializing(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;

      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryError(null);
        setRecoveryMode(true);
        void clearPendingRecovery();
        setTimeout(() => {
          try {
            router.replace('/reset-password');
          } catch {
            // The navigator may not be mounted yet; the auth guard retries.
          }
        }, 0);
      }

      applySession(nextSession ?? null);
      setInitializing(false);

      if (event === 'SIGNED_OUT') {
        setRecoveryMode(false);
        setRecoveryError(null);
        void clearPendingRecovery();
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [applySession]);

  // Native email links: exchange the code or set the session from the URL.
  useEffect(() => {
    if (Platform.OS === 'web') return;

    const handleUrl = async (url: string) => {
      const params = parseUrlParams(url);
      const linkType = params.type;
      const code = params.code;
      const accessToken = params.access_token;
      const refreshToken = params.refresh_token;
      const errorDescription = params.error_description || params.error;

      const pendingForAny = await isPendingRecoveryEmail();
      const looksLikeRecovery = linkType === 'recovery' || pendingForAny;

      if (errorDescription) {
        if (looksLikeRecovery) {
          setRecoveryError('This reset link is invalid or has expired. Request a new link to continue.');
          setRecoveryMode(false);
          void clearPendingRecovery();
          router.replace('/reset-password');
        } else {
          // For example, the user closed the Google login page. Stay on the login screen.
          logError('authLink', errorDescription);
        }
        return;
      }

      if (code) {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          logError('exchangeCodeForSession', error);
          if (looksLikeRecovery) {
            setRecoveryError('This reset link is invalid or has expired. Request a new link to continue.');
            router.replace('/reset-password');
          }
          void clearPendingRecovery();
          return;
        }
        const email = data.session?.user?.email ?? null;
        const isRecovery = linkType === 'recovery' || (await isPendingRecoveryEmail(email ?? undefined));
        await clearPendingRecovery();
        if (isRecovery) {
          setRecoveryError(null);
          setRecoveryMode(true);
          router.replace('/reset-password');
        }
        return;
      }

      if (accessToken && refreshToken) {
        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (error) {
          logError('setSessionFromLink', error);
          if (looksLikeRecovery) {
            setRecoveryError('This reset link is invalid or has expired. Request a new link to continue.');
            router.replace('/reset-password');
          }
          void clearPendingRecovery();
          return;
        }
        const email = data.session?.user?.email ?? params.email ?? null;
        const isRecovery = linkType === 'recovery' || (await isPendingRecoveryEmail(email ?? undefined));
        await clearPendingRecovery();
        if (isRecovery) {
          setRecoveryError(null);
          setRecoveryMode(true);
          router.replace('/reset-password');
        }
      }
    };

    Linking.getInitialURL()
      .then((url) => {
        if (url) void handleUrl(url);
      })
      .catch((error) => logError('getInitialURL', error));

    const subscription = Linking.addEventListener('url', ({ url }) => {
      void handleUrl(url);
    });

    return () => subscription.remove();
  }, []);

  // Load the profile when the signed-in user changes.
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) {
      setProfile(null);
      setProfileLoading(false);
      setProfileError(null);
      return;
    }

    let cancelled = false;
    setProfileLoading(true);
    setProfileError(null);
    fetchProfileForUser(userId)
      .then((loaded) => {
        if (!cancelled) setProfile(loaded);
      })
      .catch((error) => {
        if (cancelled) return;
        logError('loadProfile', error);
        setProfileError(
          friendlyError(error, 'Could not load your profile. Check your connection and try again.'),
        );
        setProfile(null);
      })
      .finally(() => {
        if (!cancelled) setProfileLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session?.user?.id, profileReloadKey]);

  const refreshProfile = useCallback(() => {
    setProfileReloadKey((key) => key + 1);
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.');
    if (!password) throw new Error('Password is required.');
    const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
    if (error) throw new Error(friendlyError(error, 'Could not log you in. Please try again.'));
    await clearPendingRecovery();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const isWeb = Platform.OS === 'web';

    // Native Android/iOS: use the native Google Sign-In SDK and sign in to Supabase
    // with the ID token. This shows Google's own account picker, so no Supabase
    // URL is shown. Never fall back to the browser OAuth flow here, because that
    // flow shows the Supabase link the user does not want.
    if (!isWeb) {
      const webClientId = (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '').trim();
      if (!webClientId || !NativeGoogleSignIn) {
        throw new Error(
          'Google sign-in is not available in this build. Please install the latest app update and try again.',
        );
      }
      const { GoogleSignin, isSuccessResponse, isErrorWithCode, statusCodes } = NativeGoogleSignIn;
      try {
        GoogleSignin.configure({ webClientId });
        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
        // Clear Google's cached account so the account picker is shown every time.
        // Without this, Google auto-selects the previously used account.
        try {
          await GoogleSignin.signOut();
        } catch {
          // Ignore: there may be no cached Google session to clear.
        }
        const response = await GoogleSignin.signIn();
        if (response?.type === 'cancelled') {
          // User closed the picker. Do nothing, no error.
          return;
        }
        if (!isSuccessResponse(response)) {
          throw new Error('Google sign-in did not complete. Please try again.');
        }
        const idToken = response?.data?.idToken;
        if (!idToken) {
          throw new Error('Could not get a Google ID token. Please try again.');
        }
        const { error } = await supabase.auth.signInWithIdToken({
          provider: 'google',
          token: idToken,
        });
        if (error) {
          throw new Error(friendlyError(error, 'Could not sign in with Google. Please try again.'));
        }
        return;
      } catch (error: any) {
        if (isErrorWithCode?.(error) && error?.code === statusCodes?.SIGN_IN_CANCELLED) {
          return;
        }
        throw new Error(friendlyError(error, 'Could not sign in with Google. Please try again.'));
      }
    }

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: getRedirectUrl(''),
        skipBrowserRedirect: !isWeb,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) {
      throw new Error(friendlyError(error, 'Could not start Google login. Please try again.'));
    }
    if (!isWeb) {
      if (!data?.url) throw new Error('Could not start Google login. Please try again.');
      try {
        await Linking.openURL(data.url);
      } catch (openError) {
        logError('openGoogleLogin', openError);
        throw new Error('Could not open the browser for Google login. Please try again.');
      }
      // The browser returns to the app with a link. The link handler above finishes the login.
    }
    // On web, the page goes to Google and returns to the app with a session.
  }, []);

  const signUp = useCallback(async (fullName: string, email: string, password: string) => {
    const cleanName = fullName.trim().replace(/\s+/g, ' ');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName) throw new Error('Full name is required.');
    if (cleanName.length > 120) throw new Error('Full name must be 120 characters or less.');
    if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.');
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: { full_name: cleanName },
        emailRedirectTo: getRedirectUrl(''),
      },
    });
    if (error) throw new Error(friendlyError(error, 'Could not create your account. Please try again.'));
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('An account with this email already exists. Try logging in instead.');
    }
    return { needsEmailConfirmation: !data.session };
  }, []);

  const resendConfirmation = useCallback(async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.');
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: cleanEmail,
      options: { emailRedirectTo: getRedirectUrl('') },
    });
    if (error) throw new Error(friendlyError(error, 'Could not resend the email right now. Please try again.'));
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.');
    await markPendingRecovery(cleanEmail);
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: getRedirectUrl('reset-password'),
    });
    if (error) {
      await clearPendingRecovery();
      throw new Error(friendlyError(error, 'Could not send the reset email. Please try again.'));
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(friendlyError(error, 'Could not update your password. Please try again.'));
    setRecoveryMode(false);
    setRecoveryError(null);
    await clearPendingRecovery();
  }, []);

  const updateProfile = useCallback(async (patch: ProfileUpdate) => {
    const userId = sessionRef.current?.user?.id;
    if (!userId) throw new Error('You are not signed in.');
    const updated = await updateProfileForUser(userId, patch);
    setProfile(updated);
    if (patch.full_name !== undefined) {
      // Keep auth metadata in sync. The profile table remains the source of truth.
      supabase.auth.updateUser({ data: { full_name: updated.full_name } }).catch(() => undefined);
    }
    return updated;
  }, []);

  const clearRecoveryState = useCallback(() => {
    setRecoveryMode(false);
    setRecoveryError(null);
    void clearPendingRecovery();
  }, []);

  const signOut = useCallback(async () => {
    // Clear Google's cached account on native so the next login shows the picker.
    if (Platform.OS !== 'web' && NativeGoogleSignIn) {
      try {
        await NativeGoogleSignIn.GoogleSignin.signOut();
      } catch {
        // Ignore: Google may not have a cached session.
      }
    }
    let remoteSignOutFailed = false;
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        remoteSignOutFailed = true;
        logError('signOut', error);
      }
    } catch (error) {
      remoteSignOutFailed = true;
      logError('signOut', error);
    }
    if (remoteSignOutFailed) {
      // The server may be unreachable. Always clear the local session on this device.
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch (localError) {
        logError('signOut local', localError);
      }
    }
    applySession(null);
    await clearPendingRecovery();
    setRecoveryMode(false);
    setRecoveryError(null);
    setProfile(null);
    setProfileError(null);
    queryClient.clear();
  }, [applySession, queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      initializing,
      profileLoading,
      profileError,
      recoveryMode,
      recoveryError,
      signIn,
      signInWithGoogle,
      signUp,
      signOut,
      resendConfirmation,
      requestPasswordReset,
      updatePassword,
      updateProfile,
      refreshProfile,
      clearRecoveryState,
    }),
    [
      session,
      profile,
      initializing,
      profileLoading,
      profileError,
      recoveryMode,
      recoveryError,
      signIn,
      signInWithGoogle,
      signUp,
      signOut,
      resendConfirmation,
      requestPasswordReset,
      updatePassword,
      updateProfile,
      refreshProfile,
      clearRecoveryState,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
