import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/contexts/ThemeProvider';
import { formatDateDisplay, formatDateLong } from '@/lib/dates';
import { formatCurrency } from '@/lib/format';
import type { Expense } from '@/lib/types';
import { AppText } from '@/components/ui/AppText';
import { CategoryIcon } from '@/components/ui/IconBadge';

interface TransactionRowProps {
  expense: Expense;
  categories?: { name: string; icon: string; color: string }[] | null;
  onPress?: () => void;
  showDescription?: boolean;
  showDate?: boolean;
  compact?: boolean;
}

export function TransactionRow({
  expense,
  categories,
  onPress,
  showDescription = false,
  showDate = true,
  compact = false,
}: TransactionRowProps) {
  const { colors } = useTheme();
  const description = expense.description?.trim();
  const dateLabel = formatDateLong(expense.transaction_date);
  const relativeDate = formatDateDisplay(expense.transaction_date);

  const body = (
    <>
      <CategoryIcon category={expense.category} categories={categories} size={compact ? 40 : 44} />
      <View style={styles.middle}>
        <AppText variant="title" numberOfLines={1}>
          {expense.expense_name}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ marginTop: 2 }}>
          {expense.category} · {expense.payment_method}
        </AppText>
        {showDate || (showDescription && description) ? (
          <AppText variant="caption" color={colors.textMuted} numberOfLines={1} style={{ marginTop: 2 }}>
            {showDate ? relativeDate : ''}
            {showDate && showDescription && description ? ' · ' : ''}
            {showDescription && description ? description : ''}
          </AppText>
        ) : null}
      </View>
      <View style={styles.right}>
        <AppText variant="amountSmall" numberOfLines={1}>
          {formatCurrency(expense.amount, expense.currency)}
        </AppText>
        <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 2 }}>
          {expense.currency}
        </AppText>
      </View>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${expense.expense_name}, ${formatCurrency(expense.amount, expense.currency)}, ${expense.category}, ${dateLabel}, ${expense.payment_method}`}
        accessibilityHint="Opens this transaction to view, edit or delete it"
        style={({ pressed }) => [styles.row, { opacity: pressed ? 0.65 : 1 }]}
      >
        {body}
      </Pressable>
    );
  }

  return <View style={styles.row}>{body}</View>;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    minHeight: 62,
  },
  middle: {
    flex: 1,
    minWidth: 0,
  },
  right: {
    alignItems: 'flex-end',
    flexShrink: 0,
    maxWidth: '42%',
  },
});
