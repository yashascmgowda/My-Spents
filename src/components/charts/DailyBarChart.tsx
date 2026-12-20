import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/contexts/ThemeProvider';
import { getHighestDay, type DailyPoint } from '@/lib/analytics';
import { formatDateWithWeekday } from '@/lib/dates';
import { formatCompactCurrency, formatCurrency } from '@/lib/format';
import { AppText } from '@/components/ui/AppText';

interface DailyBarChartProps {
  points: DailyPoint[];
  currency: string;
  plotHeight?: number;
}

function preferredDay(points: DailyPoint[]): string | null {
  const peak = getHighestDay(points);
  if (peak) return peak.date;
  return points[points.length - 1]?.date ?? null;
}

export function DailyBarChart({ points, currency, plotHeight = 116 }: DailyBarChartProps) {
  const { colors } = useTheme();
  const signature = points.map((point) => `${point.date}:${point.total}`).join('|');
  const [selectedDate, setSelectedDate] = useState<string | null>(() => preferredDay(points));

  useEffect(() => {
    setSelectedDate(preferredDay(points));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const maxTotal = useMemo(() => Math.max(0, ...points.map((point) => point.total)), [points]);
  const peak = useMemo(() => getHighestDay(points), [points]);
  const selected = points.find((point) => point.date === selectedDate) ?? points[points.length - 1];

  if (points.length === 0 || !selected) {
    return (
      <View style={[styles.empty, { minHeight: plotHeight }]}>
        <AppText variant="small" color={colors.textSecondary} center>
          No daily data to show yet.
        </AppText>
      </View>
    );
  }

  const safeMax = Math.max(maxTotal, 1);
  const step = Math.max(1, Math.ceil(points.length / 6));
  const showLabel = (index: number) =>
    index === 0 || index === points.length - 1 || index % step === 0;

  return (
    <View>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <AppText variant="caption" color={colors.textMuted}>
            SELECTED DAY
          </AppText>
          <AppText variant="title" numberOfLines={1} style={{ marginTop: 2 }}>
            {formatDateWithWeekday(selected.date)}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {selected.count} {selected.count === 1 ? 'transaction' : 'transactions'}
          </AppText>
        </View>
        <AppText variant="amountSmall" numberOfLines={1} style={{ marginLeft: 10 }}>
          {formatCurrency(selected.total, currency)}
        </AppText>
      </View>

      <View style={styles.chartRow}>
        <View style={[styles.axis, { height: plotHeight }]}>
          <AppText variant="caption" color={colors.textMuted} style={styles.axisLabel}>
            {formatCompactCurrency(maxTotal, currency)}
          </AppText>
          <AppText variant="caption" color={colors.textMuted} style={styles.axisLabel}>
            {formatCompactCurrency(maxTotal / 2, currency)}
          </AppText>
          <AppText variant="caption" color={colors.textMuted} style={styles.axisLabel}>
            {formatCompactCurrency(0, currency)}
          </AppText>
        </View>
        <View style={{ flex: 1 }}>
          <View style={[styles.gridLine, { top: 0, backgroundColor: colors.chartGrid }]} />
          <View style={[styles.gridLine, { top: plotHeight / 2, backgroundColor: colors.chartGrid }]} />
          <View style={[styles.gridLine, { top: plotHeight, backgroundColor: colors.chartGrid }]} />
          <View style={[styles.barsRow, { height: plotHeight + 22 }]}>
            {points.map((point, index) => {
              const isSelected = point.date === selected.date;
              const isPeak = peak?.date === point.date && point.total > 0;
              const height =
                maxTotal > 0 && point.total > 0 ? Math.max(4, (point.total / safeMax) * plotHeight) : 3;
              const barColor =
                point.total <= 0
                  ? colors.track
                  : isSelected
                    ? colors.primary
                    : isPeak
                      ? colors.gold
                      : '#C4B5FD';
              return (
                <Pressable
                  key={point.date}
                  onPress={() => setSelectedDate(point.date)}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatDateWithWeekday(point.date)}, ${formatCurrency(point.total, currency)}`}
                  accessibilityState={{ selected: isSelected }}
                  style={({ pressed }) => [styles.dayColumn, { opacity: pressed ? 0.7 : 1 }]}
                >
                  <View style={[styles.barArea, { height: plotHeight }]}>
                    <View style={[styles.bar, { height, backgroundColor: barColor }]} />
                  </View>
                  <View style={styles.xLabels}>
                    <AppText
                      variant="caption"
                      color={isSelected ? colors.primary : colors.textMuted}
                      style={[styles.xLabel, { fontFamily: isSelected ? 'Manrope_700Bold' : 'Manrope_500Medium' }]}
                      numberOfLines={1}
                    >
                      {showLabel(index) ? point.dayNumber : ''}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      <View style={styles.footer}>
        {peak ? (
          <View style={styles.peakRow}>
            <View style={[styles.legendDot, { backgroundColor: colors.gold }]} />
            <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }} numberOfLines={2}>
              Peak day: {formatDateWithWeekday(peak.date)} · {formatCurrency(peak.total, currency)}
            </AppText>
          </View>
        ) : (
          <AppText variant="caption" color={colors.textMuted}>
            No spending recorded in this window yet.
          </AppText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  axis: {
    width: 44,
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingRight: 4,
  },
  axisLabel: {
    fontSize: 10,
    lineHeight: 13,
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  dayColumn: {
    flex: 1,
    alignItems: 'center',
    minWidth: 5,
  },
  barArea: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '68%',
    maxWidth: 22,
    minWidth: 4,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  xLabels: {
    height: 22,
    justifyContent: 'flex-end',
    width: '100%',
    alignItems: 'center',
  },
  xLabel: {
    fontSize: 9.5,
    lineHeight: 14,
  },
  footer: {
    marginTop: 10,
  },
  peakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
