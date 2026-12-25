import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeProvider';
import { useUpdates } from '@/contexts/UpdateProvider';
import type { ThemeColors } from '@/theme/themes';
import { AppText } from './ui/AppText';
import { Button } from './ui/Button';

// The home banner appears only when an update is pending or was already found.
const VISIBLE_STATUSES = ['available', 'downloading', 'ready', 'error'] as const;

export function UpdateBanner() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    status,
    message,
    bannerVisible,
    appUpdateBannerVisible,
    downloadUpdate,
    restartToApply,
    openAppUpdate,
    dismissBanner,
  } = useUpdates();

  if (appUpdateBannerVisible) {
    return (
      <View style={[styles.wrapper, { backgroundColor: colors.primarySoft }]}>
        <View style={styles.topRow}>
          <Ionicons name="phone-portrait-outline" size={20} color={colors.primaryDark} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="title" color={colors.primaryDark} numberOfLines={1}>
              App update available
            </AppText>
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2, lineHeight: 17 }}>
              Install the new app version once to get the new logo on your phone.
            </AppText>
          </View>
          <Pressable
            onPress={dismissBanner}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close update notice"
          >
            <Ionicons name="close" size={18} color={colors.textMuted} />
          </Pressable>
        </View>

        <Button
          label="Install update"
          icon="download-outline"
          size="sm"
          variant="secondary"
          onPress={() => void openAppUpdate()}
          style={{ marginTop: 10 }}
        />
      </View>
    );
  }

  if (!bannerVisible || !(VISIBLE_STATUSES as readonly string[]).includes(status)) return null;

  const tone =
    status === 'error'
      ? { bg: colors.dangerSoft, fg: colors.danger, icon: 'alert-circle-outline' as const }
      : status === 'available'
        ? { bg: colors.primarySoft, fg: colors.primaryDark, icon: 'cloud-download-outline' as const }
        : status === 'ready'
          ? { bg: colors.successSoft, fg: colors.success, icon: 'checkmark-circle-outline' as const }
          : { bg: colors.surfaceMuted, fg: colors.textSecondary, icon: 'sync-outline' as const };

  const title =
    status === 'available'
      ? 'Update available'
      : status === 'downloading'
        ? 'Downloading update…'
        : status === 'ready'
          ? 'Update ready'
          : 'Could not download the update';

  const canDismiss = status !== 'downloading' && status !== 'ready';

  return (
    <View style={[styles.wrapper, { backgroundColor: tone.bg }]}>
      <View style={styles.topRow}>
        <Ionicons name={tone.icon} size={20} color={tone.fg} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="title" color={tone.fg} numberOfLines={1}>
            {title}
          </AppText>
          {message ? (
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2, lineHeight: 17 }}>
              {message}
            </AppText>
          ) : null}
        </View>
        {status === 'downloading' ? (
          <ActivityIndicator size="small" color={tone.fg} />
        ) : null}
        {canDismiss ? (
          <Pressable
            onPress={dismissBanner}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close update notice"
          >
            <Ionicons name="close" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {status === 'available' ? (
        <Button
          label="Update now"
          icon="cloud-download-outline"
          size="sm"
          variant="secondary"
          onPress={() => void downloadUpdate()}
          style={{ marginTop: 10 }}
        />
      ) : null}

      {status === 'ready' ? (
        <Button
          label="Restart now"
          icon="refresh-outline"
          size="sm"
          onPress={() => void restartToApply()}
          style={{ marginTop: 10 }}
        />
      ) : null}

      {status === 'error' ? (
        <Button
          label="Try again"
          icon="refresh-outline"
          size="sm"
          variant="secondary"
          onPress={() => void downloadUpdate()}
          style={{ marginTop: 10 }}
        />
      ) : null}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    wrapper: {
      borderRadius: 18,
      padding: 14,
      marginBottom: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
  });
}
