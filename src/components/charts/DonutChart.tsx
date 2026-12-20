import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { useTheme } from '@/contexts/ThemeProvider';
import type { CategorySlice } from '@/lib/analytics';
import { formatCompactCurrency, formatCurrency, formatPercent } from '@/lib/format';
import { AppText } from '@/components/ui/AppText';
import { IconBadge } from '@/components/ui/IconBadge';
import { hexToRgba } from '@/lib/color';

interface DonutChartProps {
  slices: CategorySlice[];
  currency: string;
  size?: number;
  strokeWidth?: number;
  selectedCategory?: string | null;
  onSelectCategory?: (category: string) => void;
  centerCaption?: string;
}

export function DonutChart({
  slices,
  currency,
  size = 196,
  strokeWidth = 24,
  selectedCategory,
  onSelectCategory,
  centerCaption = 'Total',
}: DonutChartProps) {
  const { colors } = useTheme();
  const total = slices.reduce((sum, slice) => sum + slice.amount, 0);
  const center = size / 2;
  const radius = (size - strokeWidth) / 2 - 2;
  const circumference = 2 * Math.PI * radius;

  if (slices.length === 0 || total <= 0) {
    return null;
  }

  let offset = 0;
  const segments = slices.map((slice) => {
    const fraction = Math.max(0, Math.min(1, slice.amount / total));
    const length = fraction * circumference;
    const gap = slices.length > 1 ? Math.min(3, length * 0.3) : 0;
    const dash = Math.max(length - gap, 0.6);
    const segmentOffset = offset;
    offset += length;
    return { slice, dash, segmentOffset, full: fraction >= 0.9995 };
  });

  return (
    <View style={styles.root}>
      <View style={[styles.chartWrap, { width: size, height: size }]}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <Circle cx={center} cy={center} r={radius} fill="none" stroke={colors.track} strokeWidth={strokeWidth} />
          <G rotation="-90" origin={`${center}, ${center}`}>
            {segments.map(({ slice, dash, segmentOffset, full }) => {
              const selected = selectedCategory === slice.category;
              const dimmed = !!selectedCategory && !selected;
              return (
                <Circle
                  key={slice.category}
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={selected ? strokeWidth + 5 : strokeWidth}
                  strokeDasharray={full ? undefined : `${dash} ${Math.max(circumference - dash, 0.1)}`}
                  strokeDashoffset={full ? 0 : -segmentOffset}
                  strokeLinecap="butt"
                  opacity={dimmed ? 0.32 : 1}
                />
              );
            })}
          </G>
        </Svg>
        <View style={styles.center} pointerEvents="none">
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {centerCaption}
          </AppText>
          <AppText variant="h2" color={colors.text} numberOfLines={1} adjustsFontSizeToFit>
            {formatCompactCurrency(total, currency)}
          </AppText>
          <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
            {slices.reduce((sum, slice) => sum + slice.count, 0)} txn
          </AppText>
        </View>
      </View>

      <View style={styles.legend}>
        {slices.map((slice) => {
          const selected = selectedCategory === slice.category;
          const rowStyle = [
            styles.legendRow,
            selected
              ? { backgroundColor: hexToRgba(slice.color, 0.1), borderColor: hexToRgba(slice.color, 0.3) }
              : { backgroundColor: 'transparent', borderColor: 'transparent' },
          ];
          const content = (
            <>
              <IconBadge icon={slice.icon} color={slice.color} size={34} iconSize={17} />
              <View style={{ flex: 1 }}>
                <AppText variant="smallMedium" numberOfLines={1}>
                  {slice.category}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                  {slice.count} {slice.count === 1 ? 'transaction' : 'transactions'} · {formatPercent(slice.percentage)}
                </AppText>
              </View>
              <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
                <AppText variant="smallMedium" numberOfLines={1}>
                  {formatCurrency(slice.amount, currency)}
                </AppText>
                <View style={[styles.dot, { backgroundColor: slice.color }]} />
              </View>
            </>
          );
          return onSelectCategory ? (
            <Pressable
              key={slice.category}
              onPress={() => onSelectCategory(slice.category)}
              accessibilityRole="button"
              accessibilityLabel={`${slice.category}, ${formatCurrency(slice.amount, currency)}, ${formatPercent(slice.percentage)}`}
              accessibilityState={{ selected }}
              style={({ pressed }) => [rowStyle, { opacity: pressed ? 0.75 : 1 }]}
            >
              {content}
            </Pressable>
          ) : (
            <View key={slice.category} style={rowStyle}>
              {content}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    gap: 14,
  },
  chartWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 34,
  },
  legend: {
    width: '100%',
    gap: 4,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1,
    minHeight: 50,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginTop: 3,
  },
});
