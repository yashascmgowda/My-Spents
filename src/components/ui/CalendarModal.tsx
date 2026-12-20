import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { addMonths, format, isSameMonth, startOfMonth } from 'date-fns';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/contexts/ThemeProvider';
import { calendarCells, parseLocalDate, toISODate, todayISO, WEEKDAY_LABELS } from '@/lib/dates';
import { AppText } from './AppText';

interface CalendarModalProps {
  visible: boolean;
  value?: string | null;
  onChange: (iso: string) => void;
  onClose: () => void;
  title?: string;
  minDate?: string | null;
  maxDate?: string | null;
  allowClear?: boolean;
  clearLabel?: string;
}

export function CalendarModal({
  visible,
  value,
  onChange,
  onClose,
  title = 'Select date',
  minDate,
  maxDate,
  allowClear = false,
  clearLabel = 'Clear date',
}: CalendarModalProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const today = todayISO();
  const [viewMonth, setViewMonth] = useState<Date>(() => startOfMonth(parseLocalDate(value || today)));

  useEffect(() => {
    if (visible) {
      setViewMonth(startOfMonth(parseLocalDate(value || todayISO())));
    }
  }, [visible, value]);

  const cells = useMemo(() => calendarCells(viewMonth), [viewMonth]);
  const isDisabled = (iso: string) => (minDate ? iso < minDate : false) || (maxDate ? iso > maxDate : false);
  const todayAllowed = !isDisabled(today);

  const choose = (iso: string) => {
    if (isDisabled(iso)) return;
    onChange(iso);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { backgroundColor: colors.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close calendar" />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              paddingBottom: Math.max(insets.bottom, 16),
              shadowColor: colors.shadow,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={styles.header}>
            <AppText variant="h3">{title}</AppText>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close calendar"
              hitSlop={8}
              style={({ pressed }) => [
                styles.closeButton,
                { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.monthRow}>
            <Pressable
              onPress={() => setViewMonth((current) => addMonths(current, -1))}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              style={({ pressed }) => [
                styles.navButton,
                { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="chevron-back" size={20} color={colors.text} />
            </Pressable>
            <AppText variant="title">{format(viewMonth, 'MMMM yyyy')}</AppText>
            <Pressable
              onPress={() => setViewMonth((current) => addMonths(current, 1))}
              accessibilityRole="button"
              accessibilityLabel="Next month"
              style={({ pressed }) => [
                styles.navButton,
                { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="chevron-forward" size={20} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAY_LABELS.map((label) => (
              <View key={label} style={styles.weekCell}>
                <AppText variant="micro" color={colors.textMuted} style={{ letterSpacing: 0.2 }}>
                  {label.slice(0, 2)}
                </AppText>
              </View>
            ))}
          </View>

          <View style={styles.grid}>
            {cells.map((date) => {
              const iso = toISODate(date);
              const disabled = isDisabled(iso);
              const selected = value === iso;
              const isToday = iso === today;
              const outside = !isSameMonth(date, viewMonth);
              return (
                <View key={iso} style={styles.dayCell}>
                  <Pressable
                    onPress={() => choose(iso)}
                    disabled={disabled}
                    accessibilityRole="button"
                    accessibilityLabel={format(date, 'd MMMM yyyy')}
                    accessibilityState={{ selected, disabled }}
                    style={({ pressed }) => [
                      styles.dayButton,
                      {
                        backgroundColor: selected
                          ? colors.primary
                          : isToday
                            ? colors.primarySoft
                            : pressed
                              ? colors.surfaceMuted
                              : 'transparent',
                        opacity: disabled ? 0.28 : pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <AppText
                      variant="bodyMedium"
                      color={
                        selected
                          ? '#FFFFFF'
                          : isToday
                            ? colors.primary
                            : outside
                              ? colors.textMuted
                              : colors.text
                      }
                      style={{ fontFamily: selected || isToday ? 'Manrope_700Bold' : 'Manrope_500Medium' }}
                    >
                      {format(date, 'd')}
                    </AppText>
                  </Pressable>
                </View>
              );
            })}
          </View>

          <View style={styles.footer}>
            <View style={styles.footerLeft}>
              <Pressable
                onPress={() => choose(today)}
                disabled={!todayAllowed}
                accessibilityRole="button"
                accessibilityLabel="Select today"
                style={({ pressed }) => [
                  styles.textButton,
                  { opacity: todayAllowed ? (pressed ? 0.6 : 1) : 0.35 },
                ]}
              >
                <AppText variant="label" color={colors.primary}>
                  Today
                </AppText>
              </Pressable>
              {allowClear ? (
                <Pressable
                  onPress={() => {
                    onChange('');
                    onClose();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={clearLabel}
                  style={({ pressed }) => [styles.textButton, { opacity: pressed ? 0.6 : 1 }]}
                >
                  <AppText variant="label" color={colors.textSecondary}>
                    {clearLabel}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              style={({ pressed }) => [
                styles.cancelButton,
                { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <AppText variant="label" color={colors.textSecondary}>
                Cancel
              </AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 520,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    paddingHorizontal: 18,
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 16,
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  navButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  weekCell: {
    width: '14.2857%',
    alignItems: 'center',
    paddingVertical: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
  },
  dayButton: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  textButton: {
    paddingVertical: 10,
    paddingHorizontal: 4,
    minHeight: 40,
    justifyContent: 'center',
  },
  cancelButton: {
    paddingHorizontal: 16,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
