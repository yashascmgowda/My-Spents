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
import { Platform } from 'react-native';
import * as Updates from 'expo-updates';

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'latest'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'error'
  | 'unavailable';

export type UpdateCheckResult = 'available' | 'latest' | 'error' | 'unavailable';

interface UpdateContextValue {
  status: UpdateStatus;
  message: string | null;
  lastCheckedAt: Date | null;
  bannerVisible: boolean;
  checkForUpdates: () => Promise<UpdateCheckResult>;
  downloadUpdate: () => Promise<boolean>;
  restartToApply: () => Promise<void>;
  dismissBanner: () => void;
}

const UpdateContext = createContext<UpdateContextValue | null>(null);

function updatesSupported(): boolean {
  return Platform.OS !== 'web' && Updates.isEnabled;
}

export function UpdateProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<UpdateStatus>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  const [bannerVisible, setBannerVisible] = useState(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busyRef = useRef(false);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const checkForUpdates = useCallback(async (): Promise<UpdateCheckResult> => {
    if (busyRef.current) return 'latest';
    if (!updatesSupported()) {
      setStatus('unavailable');
      setMessage('Updates are not available in this build.');
      return 'unavailable';
    }
    busyRef.current = true;
    clearHideTimer();
    setStatus('checking');
    setMessage(null);
    setBannerVisible(true);
    try {
      const result = await Updates.checkForUpdateAsync();
      setLastCheckedAt(new Date());
      if (result.isAvailable) {
        setStatus('available');
        setMessage('A new version of My Spents is ready to download.');
        return 'available';
      }
      setStatus('latest');
      setMessage('You are on the latest version.');
      hideTimerRef.current = setTimeout(() => setBannerVisible(false), 8000);
      return 'latest';
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : 'Could not check for updates.');
      setBannerVisible(true);
      return 'error';
    } finally {
      busyRef.current = false;
    }
  }, [clearHideTimer]);

  const downloadUpdate = useCallback(async (): Promise<boolean> => {
    if (busyRef.current) return false;
    if (!updatesSupported()) return false;
    busyRef.current = true;
    clearHideTimer();
    setStatus('downloading');
    setMessage('Downloading the update…');
    setBannerVisible(true);
    try {
      await Updates.fetchUpdateAsync();
      setStatus('ready');
      setMessage('The update is downloaded. Restart the app to use it.');
      setBannerVisible(true);
      return true;
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : 'Could not download the update.');
      return false;
    } finally {
      busyRef.current = false;
    }
  }, [clearHideTimer]);

  const restartToApply = useCallback(async () => {
    try {
      await Updates.reloadAsync();
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : 'Could not restart the app.');
    }
  }, []);

  const dismissBanner = useCallback(() => {
    clearHideTimer();
    setBannerVisible(false);
  }, [clearHideTimer]);

  // Check once when the app opens so the home screen can tell the user.
  useEffect(() => {
    void checkForUpdates();
    return clearHideTimer;
  }, [checkForUpdates, clearHideTimer]);

  const value = useMemo(
    () => ({
      status,
      message,
      lastCheckedAt,
      bannerVisible,
      checkForUpdates,
      downloadUpdate,
      restartToApply,
      dismissBanner,
    }),
    [status, message, lastCheckedAt, bannerVisible, checkForUpdates, downloadUpdate, restartToApply, dismissBanner],
  );

  return <UpdateContext.Provider value={value}>{children}</UpdateContext.Provider>;
}

export function useUpdates(): UpdateContextValue {
  const context = useContext(UpdateContext);
  if (!context) throw new Error('useUpdates must be used inside UpdateProvider');
  return context;
}
