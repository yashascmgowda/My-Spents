import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useTheme } from '@/contexts/ThemeProvider';
import type { MonthlyPoint } from '@/lib/analytics';
import { formatCompactCurrency, formatCurrency } from '@/lib/format';
import { AppText } from '@/components/ui/AppText';

interface MonthlyBarChartProps {
  points: MonthlyPoint[];
  currency: string;
  plotHeight?: number;
}

const SCROLL_THRESHOLD = 6;

function defaultMonth(points: MonthlyPoint[]): string | null {
  for (let i = points.length - 1; i >= 0; i -= 1) {
    if (points[i].total > 0) return points[i].month;
  }
  return points[points.length - 1]?.month ?? null;
}

export function MonthlyBarChart({ points, currency, plotHeight = 132 }: MonthlyBarChartProps) {
  const { colors } = useTheme();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const signature = points.map((point) => `${point.month}:${point.total}`).join('|');
  const [selectedMonth, setSelectedMonth] = useState<string | null>(() => defaultMonth(points));

  useEffect(() => {
    setSelectedMonth(defaultMonth(points));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const maxTotal = useMemo(() => Math.max(0, ...points.map((point) => point.total)), [points]);
  const totalSpent = useMemo(() => points.reduce((sum, point) => sum + point.total, 0), [points]);
  const canScroll = points.length > SCROLL_THRESHOLD;
  const selected = points.find((point) => point.month === selectedMonth) ?? points[points.length - 1];

  const scrollToEnd = () => {
    if (canScroll) {
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: false }));
    }
  };

  if (points.length === 0) {
    return (
      <View style={[styles.empty, { minHeight: plotHeight }]}>
        <AppText variant="small" color={colors.textSecondary} center>
          No monthly data to show yet.
        </AppText>
      </View>
    );
  }

  const safeMax = Math.max(maxTotal, 1);

  const bars = (
    <View style={[styles.barsRow, canScroll ? { width: points.length * 46 } : { flex: 1 }]}>
      {points.map((point) => {
        const isSelected = selected?.month === point.month;
        const height = maxTotal > 0 && point.total > 0 ? Math.max(5, (point.total / safeMax) * plotHeight) : 4;
        return (
          <Pressable
            key={point.month}
            onPress={() => setSelectedMonth(point.month)}
            accessibilityRole="button"
            accessibilityLabel={`${point.fullLabel}, ${formatCurrency(point.total, currency)}, ${point.count} transactions`}
            accessibilityState={{ selected: isSelected }}
            style={({ pressed }) => [
              styles.column,
              canScroll ? { width: 46 } : { flex: 1 },
              { opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <View style={[styles.barArea, { height: plotHeight }]}>
              <View
                style={[
                  styles.bar,
                  {
                    height,
                    backgroundColor:
                      point.total <= 0 ? colors.track : isSelected ? colors.primary : '#C4B5FD',
                    width: isSelected ? 26 : 22,
                  },
                ]}
              />
            </View>
            <AppText
              variant="caption"
              color={isSelected ? colors.primary : colors.textSecondary}
              numberOfLines={1}
              style={{ marginTop: 6, fontFamily: isSelected ? 'Manrope_700Bold' : 'Manrope_500Medium' }}
            >
              {point.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View>
      {selected ? (
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <AppText variant="caption" color={colors.textMuted}>
              {canScroll ? 'SELECTED MONTH' : `TOTAL · ${points.length} MONTHS`}
            </AppText>
            <AppText variant="title" numberOfLines={1} style={{ marginTop: 2 }}>
              {selected.fullLabel}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {selected.count} {selected.count === 1 ? 'transaction' : 'transactions'}
              {!canScroll ? ` · Period total ${formatCurrency(totalSpent, currency)}` : ''}
            </AppText>
          </View>
          <AppText variant="amountSmall" numberOfLines={1} style={{ marginLeft: 10 }}>
            {formatCurrency(selected.total, currency)}
          </AppText>
        </View>
      ) : null}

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
          {canScroll ? (
            <ScrollView
              ref={scrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              onContentSizeChange={scrollToEnd}
              style={{ marginHorizontal: -4 }}
            >
              {bars}
            </ScrollView>
          ) : (
            bars
          )}
        </View>
      </View>
      {maxTotal <= 0 ? (
        <AppText variant="caption" color={colors.textMuted} center style={{ marginTop: 10 }}>
          No spending in these months yet.
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: 14,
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
    marginTop: -1,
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
    paddingHorizontal: 4,
  },
  column: {
    alignItems: 'center',
  },
  barArea: {
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: '100%',
  },
  bar: {
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
