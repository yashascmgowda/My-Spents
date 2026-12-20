import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/contexts/ThemeProvider';
import type { PeriodComparison } from '@/lib/analytics';
import { formatCurrency, formatPercent } from '@/lib/format';
import { AppText } from '@/components/ui/AppText';
import { TrendPill } from '@/components/ui/TrendPill';

interface MonthComparisonBarsProps {
  comparison: PeriodComparison;
  showTitle?: boolean;
}

export function comparisonExplanation(comparison: PeriodComparison): string {
  const { direction, percentChange, currentLabel, previousLabel, difference } = comparison;
  if (direction === 'new') {
    return `No expenses were recorded in ${previousLabel}. This month's spending is new.`;
  }
  if (direction === 'flat') {
    return comparison.current === 0
      ? `No spending has been recorded in ${currentLabel} or ${previousLabel} yet.`
      : `Spending is unchanged from ${previousLabel}.`;
  }
  const pct = percentChange == null ? '' : ` (${formatPercent(percentChange)} ${direction === 'up' ? 'higher' : 'lower'})`;
  if (direction === 'up') {
    return `You spent ${formatCurrency(Math.abs(difference), comparison.currency)} more than ${previousLabel}${pct}.`;
  }
  return `You spent ${formatCurrency(Math.abs(difference), comparison.currency)} less than ${previousLabel}${pct}.`;
}

export function MonthComparisonBars({ comparison, showTitle = true }: MonthComparisonBarsProps) {
  const { colors } = useTheme();
  const max = Math.max(comparison.current, comparison.previous, 0);
  const withSymbol = (value: number) => formatCurrency(value, comparison.currency);

  return (
    <View>
      {showTitle ? (
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <AppText variant="caption" color={colors.textMuted}>
              MONTH COMPARISON
            </AppText>
            <AppText variant="title" style={{ marginTop: 2 }}>
              {comparison.currentLabel} vs {comparison.previousLabel}
            </AppText>
          </View>
          <TrendPill direction={comparison.direction} percentChange={comparison.percentChange} />
        </View>
      ) : null}

      <View style={styles.bars}>
        <View style={styles.barBlock}>
          <View style={styles.barLabelRow}>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1 }}>
              {comparison.previousLabel}
            </AppText>
            <AppText variant="smallMedium" color={colors.textSecondary} numberOfLines={1}>
              {withSymbol(comparison.previous)}
            </AppText>
          </View>
          <View style={[styles.barTrack, { backgroundColor: colors.track }]}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${max > 0 ? Math.min(100, (comparison.previous / max) * 100) : 0}%`,
                  backgroundColor: '#C4B5FD',
                },
              ]}
            />
          </View>
        </View>

        <View style={styles.barBlock}>
          <View style={styles.barLabelRow}>
            <AppText variant="caption" color={colors.text} numberOfLines={1} style={{ flex: 1, fontFamily: 'Manrope_600SemiBold' }}>
              {comparison.currentLabel}
            </AppText>
            <AppText variant="smallMedium" numberOfLines={1}>
              {withSymbol(comparison.current)}
            </AppText>
          </View>
          <View style={[styles.barTrack, { backgroundColor: colors.track }]}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${max > 0 ? Math.min(100, (comparison.current / max) * 100) : 0}%`,
                  backgroundColor: colors.primary,
                },
              ]}
            />
          </View>
        </View>
      </View>

      <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 10, lineHeight: 19 }}>
        {comparisonExplanation(comparison)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  bars: {
    gap: 11,
  },
  barBlock: {
    gap: 5,
  },
  barLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  barTrack: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 5,
  },
});
