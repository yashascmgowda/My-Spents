import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeProvider';
import { formatPercent } from '@/lib/format';
import type { TrendDirection } from '@/lib/analytics';
import { AppText } from './AppText';

interface TrendPillProps {
  direction: TrendDirection;
  percentChange: number | null;
  newLabel?: string;
  flatLabel?: string;
  size?: 'sm' | 'md';
  light?: boolean;
}

export function trendColors(direction: TrendDirection, colors: ReturnType<typeof useTheme>['colors']) {
  switch (direction) {
    case 'up':
      return { fg: '#B45309', bg: colors.warningSoft };
    case 'down':
      return { fg: colors.success, bg: colors.successSoft };
    case 'new':
      return { fg: colors.primary, bg: colors.primarySoft };
    default:
      return { fg: colors.textSecondary, bg: colors.surfaceMuted };
  }
}

export function trendSummary(
  direction: TrendDirection,
  percentChange: number | null,
  options: { newLabel?: string; flatLabel?: string } = {},
): string {
  if (direction === 'new') return options.newLabel ?? 'New spending';
  if (direction === 'flat') return options.flatLabel ?? 'No change';
  if (percentChange == null || !Number.isFinite(percentChange)) {
    return direction === 'up' ? 'Higher' : 'Lower';
  }
  return formatPercent(percentChange);
}

export function TrendPill({
  direction,
  percentChange,
  newLabel = 'New spending',
  flatLabel = 'No change',
  size = 'sm',
}: TrendPillProps) {
  const { colors } = useTheme();
  const tone = trendColors(direction, colors);
  const icon =
    direction === 'up'
      ? 'trending-up'
      : direction === 'down'
        ? 'trending-down'
        : direction === 'new'
          ? 'sparkles'
          : 'remove';
  const label = trendSummary(direction, percentChange, { newLabel, flatLabel });

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: tone.bg,
          paddingVertical: size === 'sm' ? 4 : 6,
          paddingHorizontal: size === 'sm' ? 8 : 10,
        },
      ]}
    >
      <Ionicons name={icon} size={size === 'sm' ? 12 : 14} color={tone.fg} />
      <AppText variant={size === 'sm' ? 'caption' : 'smallMedium'} color={tone.fg}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    borderRadius: 999,
  },
});
