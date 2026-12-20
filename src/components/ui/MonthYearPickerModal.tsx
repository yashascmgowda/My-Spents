import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/contexts/ThemeProvider';
import { monthDate } from '@/lib/dates';
import { AppText } from './AppText';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

interface MonthYearPickerModalProps {
  visible: boolean;
  value: string;
  onChange: (monthKey: string) => void;
  onClose: () => void;
  title?: string;
  maxMonthKey?: string;
}

export function MonthYearPickerModal({
  visible,
  value,
  onChange,
  onClose,
  title = 'Select month and year',
  maxMonthKey,
}: MonthYearPickerModalProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const valueYear = monthDate(value).getFullYear();
  const [year, setYear] = useState(valueYear);

  useEffect(() => {
    if (visible) setYear(monthDate(value).getFullYear());
  }, [visible, value]);

  const selectedMonth = monthDate(value).getMonth();
  const selectedYear = valueYear;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { backgroundColor: colors.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close month picker" />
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
              accessibilityLabel="Close month picker"
              hitSlop={8}
              style={({ pressed }) => [
                styles.closeButton,
                { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.yearRow}>
            <Pressable
              onPress={() => setYear((y) => Math.max(1970, y - 1))}
              accessibilityRole="button"
              accessibilityLabel="Previous year"
              style={({ pressed }) => [
                styles.navButton,
                { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="chevron-back" size={20} color={colors.text} />
            </Pressable>
            <AppText variant="h2">{year}</AppText>
            <Pressable
              onPress={() => setYear((y) => Math.min(2100, y + 1))}
              accessibilityRole="button"
              accessibilityLabel="Next year"
              style={({ pressed }) => [
                styles.navButton,
                { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="chevron-forward" size={20} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.grid}>
            {MONTH_NAMES.map((name, index) => {
              const key = `${year}-${String(index + 1).padStart(2, '0')}`;
              const selected = selectedYear === year && selectedMonth === index;
              const disabled = !!maxMonthKey && key > maxMonthKey;
              return (
                <Pressable
                  key={name}
                  onPress={() => {
                    if (disabled) return;
                    onChange(key);
                    onClose();
                  }}
                  disabled={disabled}
                  accessibilityRole="button"
                  accessibilityLabel={`${name} ${year}`}
                  accessibilityState={{ selected, disabled }}
                  style={({ pressed }) => [
                    styles.monthButton,
                    {
                      backgroundColor: selected
                        ? colors.primary
                        : pressed
                          ? colors.surfaceMuted
                          : colors.inputBg,
                      borderColor: selected ? colors.primary : colors.border,
                      opacity: disabled ? 0.32 : pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <AppText
                    variant="smallMedium"
                    color={selected ? '#FFFFFF' : colors.text}
                    numberOfLines={1}
                  >
                    {name.slice(0, 3)}
                  </AppText>
                </Pressable>
              );
            })}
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
    marginBottom: 8,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  navButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  monthButton: {
    width: '31%',
    flexGrow: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    marginTop: 14,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
