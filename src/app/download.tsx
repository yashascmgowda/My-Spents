import React, { useEffect } from 'react';
import { Linking, Platform, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/contexts/ThemeProvider';

const APK_URL =
  'https://expo.dev/artifacts/eas/XNs5cmkX0EdzDmE3Js3Z6Bya2pcLOexKuvMpPcRd2pU.apk';

export default function DownloadScreen() {
  const { colors } = useTheme();

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.href = APK_URL;
    } else {
      Linking.openURL(APK_URL).catch(() => undefined);
    }
  }, []);

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        backgroundColor: colors.background,
        gap: 16,
      }}
    >
      <AppText variant="h2" center>
        Download My Spents
      </AppText>
      <AppText variant="small" color={colors.textSecondary} center>
        Starting the Android download. If it does not start, tap the button below.
      </AppText>
      <Button label="Download APK" onPress={() => Linking.openURL(APK_URL)} />
    </View>
  );
}
