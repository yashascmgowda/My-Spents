import React, { useEffect } from 'react';
import { Redirect, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/manrope';
import { Alert, LogBox, Platform, View } from 'react-native';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { SetupThemeProvider, ThemeProvider, useTheme } from '@/contexts/ThemeProvider';
import { ToastProvider } from '@/contexts/ToastProvider';
import { ConfirmProvider } from '@/components/ui/ConfirmProvider';
import { AppText } from '@/components/ui/AppText';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { SetupScreen } from '@/components/ui/SetupScreen';
import { isSupabaseConfigured } from '@/lib/supabase';
import * as Updates from 'expo-updates';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

// react-native-svg on web emits a few React DOM prop warnings in development only.
LogBox.ignoreLogs(['Unknown event handler property', 'Invalid DOM property']);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 10_000,
    },
    mutations: {
      retry: 0,
    },
  },
});

function BootView() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
      <BrandMark size={64} />
      <AppText variant="h2" style={{ marginTop: 16 }}>
        My Spents
      </AppText>
      <AppText variant="caption" color={colors.primary} style={{ marginTop: 4 }}>
        Track. Understand. Save.
      </AppText>
    </View>
  );
}

function ProfileProblemScreen() {
  const { colors } = useTheme();
  const { profileError, profileLoading, refreshProfile, signOut } = useAuth();
  const { user } = useAuth();

  if (profileLoading) return <BootView />;

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        backgroundColor: colors.background,
      }}
    >
      <BrandMark size={56} />
      <AppText variant="h2" center style={{ marginTop: 18 }}>
        We could not open your account
      </AppText>
      <AppText variant="small" color={colors.textSecondary} center style={{ marginTop: 8, maxWidth: 340, lineHeight: 20 }}>
        {profileError ?? 'Your profile could not be loaded. Check your connection and try again.'}
      </AppText>
      {user?.email ? (
        <AppText variant="caption" color={colors.textMuted} center style={{ marginTop: 10 }}>
          Signed in as {user.email}
        </AppText>
      ) : null}
      <View style={{ width: '100%', maxWidth: 340, gap: 10, marginTop: 20 }}>
        <Button label="Try again" onPress={refreshProfile} icon="refresh-outline" />
        <Button label="Log out" onPress={() => void signOut()} variant="outline" icon="log-out-outline" />
      </View>
    </View>
  );
}

function AppNavigator() {
  const { colors } = useTheme();
  const { initializing, session, recoveryMode, profileError, profileLoading, profile } = useAuth();
  const segments = useSegments();

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (!Updates.isEnabled) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await Updates.checkForUpdateAsync();
        if (cancelled || !result.isAvailable) return;
        Alert.alert(
          'Update available',
          'A new version of My Spents is ready. Restart now to use it?',
          [
            { text: 'Later', style: 'cancel' },
            {
              text: 'Restart',
              onPress: async () => {
                try {
                  await Updates.fetchUpdateAsync();
                  await Updates.reloadAsync();
                } catch (e) {
                  console.warn('Update failed', e);
                }
              },
            },
          ],
        );
      } catch (e) {
        // ignore update errors in dev/Expo Go
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const rootSegment = (segments as string[])[0];
  const inAuthGroup = rootSegment === '(auth)';
  const onResetScreen = rootSegment === 'reset-password';
  const onDownloadScreen = rootSegment === 'download';

  if (initializing) return <BootView />;

  // Guard routes declaratively so signed-out users never render app screens
  // and signed-in users never see the welcome/login flow.
  if (!session && !inAuthGroup && !onResetScreen && !onDownloadScreen) {
    return <Redirect href="/(auth)/welcome" />;
  }
  if (session && inAuthGroup) {
    return <Redirect href="/(tabs)" />;
  }
  if (session && recoveryMode && !onResetScreen) {
    return <Redirect href="/reset-password" />;
  }

  // Wait for the signed-in user's profile before screens read their preferences.
  if (session && !profile && !profileError) return <BootView />;

  if (session && profileError && !profileLoading) {
    return <ProfileProblemScreen />;
  }

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        <Stack.Screen name="reset-password" options={{ animation: 'fade' }} />
        <Stack.Screen name="download" options={{ animation: 'fade' }} />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="expense-form" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="lending/index" />
        <Stack.Screen name="lending/form" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="lending/[id]" />
        <Stack.Screen name="reports" />
        <Stack.Screen name="categories" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="change-password" />
      </Stack>
    </>
  );
}

function ConfiguredApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemeProvider>
          <ToastProvider>
            <ConfirmProvider>
              <AppNavigator />
            </ConfirmProvider>
          </ToastProvider>
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <SafeAreaProvider>
      {isSupabaseConfigured ? (
        <ConfiguredApp />
      ) : (
        <SetupThemeProvider>
          <SetupScreen />
        </SetupThemeProvider>
      )}
    </SafeAreaProvider>
  );
}
