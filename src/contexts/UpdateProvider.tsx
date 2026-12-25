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
import { isAndroidAppUpdateAvailable, openAppUpdateDownload } from '@/lib/appUpdate';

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
  appUpdateAvailable: boolean;
  appUpdateBannerVisible: boolean;
  checkForUpdates: () => Promise<UpdateCheckResult>;
  downloadUpdate: () => Promise<boolean>;
  restartToApply: () => Promise<void>;
  openAppUpdate: () => Promise<boolean>;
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
  const [appUpdateDismissed, setAppUpdateDismissed] = useState(false);
  const busyRef = useRef(false);
  const appUpdateAvailable = useMemo(() => isAndroidAppUpdateAvailable(), []);

  const checkForUpdates = useCallback(async (): Promise<UpdateCheckResult> => {
    if (busyRef.current) return 'latest';
    if (!updatesSupported()) {
      setStatus('unavailable');
      setMessage('Updates are not available in this build.');
      return 'unavailable';
    }
    busyRef.current = true;
    setStatus('checking');
    setMessage(null);
    try {
      const result = await Updates.checkForUpdateAsync();
      setLastCheckedAt(new Date());
      if (result.isAvailable) {
        setStatus('available');
        setMessage('A new version of My Spents is ready to download.');
        setBannerVisible(true);
        return 'available';
      }
      // No pending update: keep the home screen clean.
      setStatus('latest');
      setMessage('You are on the latest version.');
      setBannerVisible(false);
      return 'latest';
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : 'Could not check for updates.');
      setBannerVisible(false);
      return 'error';
    } finally {
      busyRef.current = false;
    }
  }, []);

  const downloadUpdate = useCallback(async (): Promise<boolean> => {
    if (busyRef.current) return false;
    if (!updatesSupported()) return false;
    busyRef.current = true;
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
      setBannerVisible(true);
      return false;
    } finally {
      busyRef.current = false;
    }
  }, []);

  const restartToApply = useCallback(async () => {
    try {
      await Updates.reloadAsync();
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : 'Could not restart the app.');
      setBannerVisible(true);
    }
  }, []);

  const openAppUpdate = useCallback(async (): Promise<boolean> => {
    return openAppUpdateDownload();
  }, []);

  const dismissBanner = useCallback(() => {
    setBannerVisible(false);
    setAppUpdateDismissed(true);
  }, []);

  // Check once when the app opens. The banner shows only if an update is pending.
  useEffect(() => {
    void checkForUpdates();
  }, [checkForUpdates]);

  const value = useMemo(
    () => ({
      status,
      message,
      lastCheckedAt,
      bannerVisible,
      appUpdateAvailable,
      appUpdateBannerVisible: appUpdateAvailable && !appUpdateDismissed,
      checkForUpdates,
      downloadUpdate,
      restartToApply,
      openAppUpdate,
      dismissBanner,
    }),
    [
      status,
      message,
      lastCheckedAt,
      bannerVisible,
      appUpdateAvailable,
      appUpdateDismissed,
      checkForUpdates,
      downloadUpdate,
      restartToApply,
      openAppUpdate,
      dismissBanner,
    ],
  );

  return <UpdateContext.Provider value={value}>{children}</UpdateContext.Provider>;
}

export function useUpdates(): UpdateContextValue {
  const context = useContext(UpdateContext);
  if (!context) throw new Error('useUpdates must be used inside UpdateProvider');
  return context;
}
