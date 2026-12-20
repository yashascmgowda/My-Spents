import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeProvider';
import { statusLabel } from '@/lib/lending';
import type { LendingStatus } from '@/lib/types';
import { AppText } from './AppText';

interface StatusPillProps {
  status: LendingStatus;
  overdue?: boolean;
}

export function StatusPill({ status, overdue = false }: StatusPillProps) {
  const { colors } = useTheme();
  const tone =
    status === 'repaid'
      ? { fg: colors.success, bg: colors.successSoft, icon: 'checkmark-circle' as const }
      : status === 'partial'
        ? { fg: colors.info, bg: colors.infoSoft, icon: 'pie-chart' as const }
        : overdue
          ? { fg: colors.danger, bg: colors.dangerSoft, icon: 'alert-circle' as const }
          : { fg: '#B45309', bg: colors.warningSoft, icon: 'time' as const };

  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]}>
      <Ionicons name={tone.icon} size={12} color={tone.fg} />
      <AppText variant="caption" color={tone.fg}>
        {overdue && status !== 'repaid' ? 'Overdue' : statusLabel(status)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
});
