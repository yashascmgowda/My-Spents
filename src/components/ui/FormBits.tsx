import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeProvider';
import { AppText } from './AppText';

export function FormErrorBanner({ message }: { message: string | null }) {
  const { colors } = useTheme();
  if (!message) return null;
  return (
    <View style={[styles.banner, { backgroundColor: colors.dangerSoft, borderColor: 'rgba(220, 38, 38, 0.18)' }]}>
      <Ionicons name="alert-circle" size={18} color={colors.danger} />
      <AppText variant="small" color={colors.danger} style={{ flex: 1, lineHeight: 20 }}>
        {message}
      </AppText>
    </View>
  );
}

export function InfoBanner({
  message,
  tone = 'info',
}: {
  message: string;
  tone?: 'info' | 'success' | 'warning';
}) {
  const { colors } = useTheme();
  const palette =
    tone === 'success'
      ? { bg: colors.successSoft, fg: colors.success, icon: 'checkmark-circle' as const }
      : tone === 'warning'
        ? { bg: colors.warningSoft, fg: '#B45309', icon: 'alert-circle' as const }
        : { bg: colors.infoSoft, fg: colors.info, icon: 'information-circle' as const };
  return (
    <View style={[styles.banner, { backgroundColor: palette.bg, borderColor: 'transparent' }]}>
      <Ionicons name={palette.icon} size={18} color={palette.fg} />
      <AppText variant="small" color={palette.fg} style={{ flex: 1, lineHeight: 20 }}>
        {message}
      </AppText>
    </View>
  );
}

export function PasswordToggle({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onToggle}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={visible ? 'Hide password' : 'Show password'}
      style={({ pressed }) => [{ padding: 4, opacity: pressed ? 0.6 : 1 }]}
    >
      <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
});
