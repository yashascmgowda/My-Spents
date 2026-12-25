import { Linking, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

// Android versionCode of the latest APK. Raise this when a new APK is built.
// OTA updates can change the app screen, but only a new APK can change the app icon.
export const LATEST_ANDROID_VERSION_CODE = 5;

// Direct link to the latest APK. The in-app installer opens this link.
export const LATEST_APK_URL =
  'https://expo.dev/artifacts/eas/jSrkZbRZRvCr44Dsyk3uKp4bg88tJOje_ZKr9uObA2o.apk';

interface ApplicationNativeModule {
  nativeBuildVersion?: string | null;
}

let cachedBuildVersion: number | null | undefined;

/**
 * Reads the Android versionCode of the installed APK.
 * Old builds do not have this native module, so the result is null for them.
 */
export function getInstalledAndroidVersionCode(): number | null {
  if (Platform.OS !== 'android') return null;
  if (cachedBuildVersion !== undefined) return cachedBuildVersion;
  try {
    const application = requireOptionalNativeModule<ApplicationNativeModule>('ExpoApplication');
    const parsed = application?.nativeBuildVersion
      ? Number.parseInt(application.nativeBuildVersion, 10)
      : Number.NaN;
    cachedBuildVersion = Number.isFinite(parsed) ? parsed : null;
  } catch {
    cachedBuildVersion = null;
  }
  return cachedBuildVersion;
}

/**
 * True when the installed APK is older than the latest APK.
 * OTA updates cannot swap the launcher icon, so this needs one APK install.
 */
export function isAndroidAppUpdateAvailable(): boolean {
  if (Platform.OS !== 'android') return false;
  const installed = getInstalledAndroidVersionCode();
  if (installed == null) return true;
  return installed < LATEST_ANDROID_VERSION_CODE;
}

export async function openAppUpdateDownload(): Promise<boolean> {
  try {
    await Linking.openURL(LATEST_APK_URL);
    return true;
  } catch {
    return false;
  }
}
