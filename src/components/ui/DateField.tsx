import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeProvider';
import { formatDateLong } from '@/lib/dates';
import { AppText } from './AppText';

interface DateFieldProps {
  label: string;
  value: string | null;
  placeholder?: string;
  onPress: () => void;
  error?: string | null;
  hint?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  optional?: boolean;
}

export function DateField({
  label,
  value,
  placeholder = 'Select a date',
  onPress,
  error,
  hint,
  icon = 'calendar-outline',
  optional = false,
}: DateFieldProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <AppText variant="label" style={{ marginLeft: 2 }}>
        {label}
        {optional ? <AppText variant="label" color={colors.textMuted}> (optional)</AppText> : null}
      </AppText>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? formatDateLong(value) : placeholder}`}
        style={({ pressed }) => [
          styles.field,
          {
            backgroundColor: colors.inputBg,
            borderColor: error ? colors.danger : colors.border,
            borderWidth: error ? 1.6 : 1,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        <Ionicons name={icon} size={19} color={colors.textMuted} />
        <AppText variant="bodyMedium" color={value ? colors.text : colors.textMuted} style={styles.value}>
          {value ? formatDateLong(value) : placeholder}
        </AppText>
        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
      </Pressable>
      {error ? (
        <View style={styles.errorRow}>
          <Ionicons name="alert-circle-outline" size={14} color={colors.danger} />
          <AppText variant="caption" color={colors.danger} style={{ flex: 1 }}>
            {error}
          </AppText>
        </View>
      ) : hint ? (
        <AppText variant="caption" color={colors.textMuted} style={{ marginLeft: 2 }}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 7,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 15,
    minHeight: 52,
    paddingHorizontal: 14,
    gap: 9,
  },
  value: {
    flex: 1,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 2,
  },
});
