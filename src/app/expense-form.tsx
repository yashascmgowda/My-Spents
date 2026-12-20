import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeProvider';
import { useToast } from '@/contexts/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import {
  useCreateExpense,
  useDeleteExpense,
  useExpenses,
  useUpdateExpense,
} from '@/hooks/useExpenses';
import { useCategories } from '@/hooks/useCategories';
import { DEFAULT_CATEGORIES, getCategoryMeta } from '@/lib/categories';
import { getCurrency, CURRENCY_PICKER_OPTIONS } from '@/lib/currencies';
import { todayISO } from '@/lib/dates';
import {
  formatCurrency,
  sanitizeAmountInput,
  validateAmount,
} from '@/lib/format';
import { PAYMENT_METHOD_OPTIONS } from '@/lib/payments';
import {
  PAYMENT_METHODS,
  type ExpenseInput,
  type PaymentMethod,
} from '@/lib/types';
import type { ThemeColors } from '@/theme/themes';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { CalendarModal } from '@/components/ui/CalendarModal';
import { Card } from '@/components/ui/Card';
import { DateField } from '@/components/ui/DateField';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormErrorBanner } from '@/components/ui/FormBits';
import { IconBadge } from '@/components/ui/IconBadge';
import { Input } from '@/components/ui/Input';
import { FormScreen, LoadingView, ScreenHeader, Screen } from '@/components/ui/Screen';
import { SelectSheet } from '@/components/ui/SelectSheet';

interface FormErrors {
  amount?: string;
  name?: string;
  category?: string;
  date?: string;
  paymentMethod?: string;
  notes?: string;
  currency?: string;
}

interface FormSnapshot {
  name: string;
  amountInput: string;
  category: string;
  date: string;
  currency: string;
  paymentMethod: PaymentMethod | '';
  notes: string;
}

function snapshotOf(values: FormSnapshot): string {
  return JSON.stringify(values);
}

export default function ExpenseFormScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const editingId = typeof params.id === 'string' && params.id.length > 0 ? params.id : undefined;

  const { profile } = useAuth();
  const { showToast } = useToast();
  const confirm = useConfirm();

  const { data: expenses = [], isLoading: expensesLoading } = useExpenses();
  const { data: categories = [] } = useCategories();
  const createExpense = useCreateExpense();
  const updateExpense = useUpdateExpense();
  const deleteExpense = useDeleteExpense();

  const editing = editingId ? expenses.find((expense) => expense.id === editingId) : undefined;
  const today = todayISO();
  const defaultCurrency = profile?.default_currency ?? 'INR';
  const lastUsedMethod =
    expenses.find((expense) => PAYMENT_METHODS.includes(expense.payment_method))?.payment_method ?? 'Cash';

  const [name, setName] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState('');
  const [date, setDate] = useState(today);
  const [currency, setCurrency] = useState(defaultCurrency);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>(lastUsedMethod);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [hydratedId, setHydratedId] = useState<string | null>(null);
  const [initialSnapshot, setInitialSnapshot] = useState(() =>
    snapshotOf({
      name: '',
      amountInput: '',
      category: '',
      date: today,
      currency: defaultCurrency,
      paymentMethod: lastUsedMethod,
      notes: '',
    }),
  );
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [currencySheetOpen, setCurrencySheetOpen] = useState(false);

  // Fill the form when an existing expense arrives from the database.
  useEffect(() => {
    if (!editingId || !editing || hydratedId === editing.id) return;
    const loadedAmount = Number.isFinite(Number(editing.amount)) ? String(editing.amount) : '';
    setName(editing.expense_name);
    setAmountInput(loadedAmount);
    setCategory(editing.category);
    setDate(editing.transaction_date);
    setCurrency(editing.currency);
    setPaymentMethod(editing.payment_method);
    setNotes(editing.description ?? '');
    setInitialSnapshot(
      snapshotOf({
        name: editing.expense_name,
        amountInput: loadedAmount,
        category: editing.category,
        date: editing.transaction_date,
        currency: editing.currency,
        paymentMethod: editing.payment_method,
        notes: editing.description ?? '',
      }),
    );
    setHydratedId(editing.id);
  }, [editingId, editing, hydratedId]);

  const categoryChoices = useMemo(() => {
    const base =
      categories.length > 0
        ? categories.map((item) => ({ name: item.name, icon: item.icon, color: item.color }))
        : DEFAULT_CATEGORIES.map((item) => ({ name: item.name, icon: item.icon, color: item.color }));
    if (editing && !base.some((item) => item.name === editing.category)) {
      const fallback = getCategoryMeta(editing.category, categories);
      return [...base, { name: editing.category, icon: fallback.icon, color: fallback.color }];
    }
    return base;
  }, [categories, editing]);

  const currentSnapshot = snapshotOf({ name, amountInput, category, date, currency, paymentMethod, notes });
  const dirty = currentSnapshot !== initialSnapshot;
  const busy = submitting || deleting;

  const clearError = (key: keyof FormErrors) => {
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/transactions');
  }, [router]);

  const handleCancel = async () => {
    if (busy) return;
    if (dirty) {
      const discard = await confirm({
        title: 'Discard changes?',
        message: editing
          ? 'Your changes to this expense will not be saved.'
          : 'The details you entered will be lost.',
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
        destructive: true,
      });
      if (!discard) return;
    }
    leave();
  };

  const validate = (): { valid: boolean; input: ExpenseInput | null } => {
    const next: FormErrors = {};
    const cleanName = name.trim();
    if (!cleanName) next.name = 'Expense name is required.';
    else if (cleanName.length > 120) next.name = 'Expense name must be 120 characters or less.';

    const amountResult = validateAmount(amountInput, 'Amount');
    if (!amountResult.valid) next.amount = amountResult.error ?? 'Enter a valid amount.';

    if (!category) next.category = 'Choose a category.';
    else if (category.length > 40) next.category = 'Category must be 40 characters or less.';

    if (!date) next.date = 'Choose a date.';
    else if (date > today) next.date = 'The date cannot be in the future.';

    if (!CURRENCY_PICKER_OPTIONS.some((option) => option.value === currency)) {
      next.currency = 'Choose a supported currency.';
    }

    if (!paymentMethod || !PAYMENT_METHODS.includes(paymentMethod)) {
      next.paymentMethod = 'Choose a payment method.';
    }

    if (notes.length > 500) next.notes = 'Notes must be 500 characters or less.';

    setErrors(next);
    if (Object.keys(next).length > 0 || !amountResult.value) {
      return { valid: false, input: null };
    }
    return {
      valid: true,
      input: {
        expense_name: cleanName,
        amount: amountResult.value,
        category,
        transaction_date: date,
        currency,
        payment_method: paymentMethod as PaymentMethod,
        description: notes.trim() ? notes.trim() : null,
      },
    };
  };

  const handleSave = async () => {
    setSubmitError(null);
    if (busy) return;
    const result = validate();
    if (!result.valid || !result.input) {
      setSubmitError(null);
      showToast('Please fix the highlighted fields.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (editingId) {
        await updateExpense.mutateAsync({ id: editingId, input: result.input });
        showToast('Expense updated.', 'success');
      } else {
        await createExpense.mutateAsync(result.input);
        showToast('Expense added.', 'success');
      }
      // Prevent a "discard changes" prompt when leaving after a successful save.
      setInitialSnapshot(snapshotOf({ name, amountInput, category, date, currency, paymentMethod, notes }));
      leave();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save the expense. Please try again.';
      setSubmitError(message);
      showToast(message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editing || busy) return;
    const ok = await confirm({
      title: 'Delete this expense?',
      message: `“${editing.expense_name}” (${formatCurrency(editing.amount, editing.currency)}) will be removed from your dashboard, reports and analytics. This cannot be undone.`,
      confirmLabel: 'Delete expense',
      cancelLabel: 'Keep it',
      destructive: true,
    });
    if (!ok) return;
    setDeleting(true);
    setSubmitError(null);
    try {
      await deleteExpense.mutateAsync(editing.id);
      showToast('Expense deleted.', 'success');
      leave();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not delete the expense. Please try again.';
      setSubmitError(message);
      showToast(message, 'error');
    } finally {
      setDeleting(false);
    }
  };

  // Existing expense is still loading or cannot be found.
  if (editingId && !editing) {
    if (expensesLoading) {
      return (
        <Screen edges={['top', 'bottom']}>
          <ScreenHeader title="Edit expense" onBack={leave} fallbackRoute="/(tabs)/transactions" />
          <LoadingView message="Loading expense…" />
        </Screen>
      );
    }
    return (
      <FormScreen edges={['top', 'bottom']}>
        <ScreenHeader title="Edit expense" onBack={leave} fallbackRoute="/(tabs)/transactions" />
        <Card>
          <EmptyState
            icon="receipt-outline"
            title="Transaction not found"
            message="This expense may have been deleted already. Go back to see your current transactions."
            actionLabel="Back to transactions"
            onAction={() => router.replace('/(tabs)/transactions')}
          />
        </Card>
      </FormScreen>
    );
  }

  if (editingId && !hydratedId) {
    return (
      <Screen edges={['top', 'bottom']}>
        <ScreenHeader title="Edit expense" onBack={leave} fallbackRoute="/(tabs)/transactions" />
        <LoadingView message="Loading expense…" />
      </Screen>
    );
  }

  const currencyInfo = getCurrency(currency);
  const selectedCategoryMeta = categoryChoices.find((item) => item.name === category);

  return (
    <FormScreen
      edges={['top', 'bottom']}
      footer={
        <View style={styles.footerRow}>
          <View style={{ flex: 1 }}>
            <Button label="Cancel" variant="outline" onPress={() => void handleCancel()} disabled={busy} />
          </View>
          <View style={{ flex: 1.55 }}>
            <Button
              label={editingId ? 'Save changes' : 'Save expense'}
              icon="checkmark"
              onPress={() => void handleSave()}
              loading={submitting}
              disabled={busy}
              testID="save-expense-button"
            />
          </View>
        </View>
      }
    >
      <ScreenHeader
        title={editingId ? 'Edit expense' : 'Add expense'}
        subtitle={editingId ? 'Update the details or delete this expense' : 'Record an expense in about 10 seconds'}
        onBack={() => void handleCancel()}
        fallbackRoute="/(tabs)"
      />

      <FormErrorBanner message={submitError} />

      {/* Amount + currency */}
      <Card padding={16}>
        <View style={styles.amountHeader}>
          <AppText variant="micro" color={colors.textMuted}>
            AMOUNT
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {currencyInfo.name}
          </AppText>
        </View>
        <View style={styles.amountRow}>
          <Pressable
            onPress={() => setCurrencySheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Currency ${currency}. Tap to change.`}
            style={({ pressed }) => [
              styles.currencyPill,
              { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder, opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <AppText variant="title" color={colors.primaryDark}>
              {currencyInfo.symbol}
            </AppText>
            <AppText variant="label" color={colors.primaryDark}>
              {currency}
            </AppText>
            <Ionicons name="chevron-down" size={14} color={colors.primary} />
          </Pressable>
          <TextInput
            value={amountInput}
            onChangeText={(text) => {
              setAmountInput(sanitizeAmountInput(text));
              clearError('amount');
            }}
            onBlur={() => {
              if (amountInput.endsWith('.')) setAmountInput(amountInput.slice(0, -1));
            }}
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            keyboardType="decimal-pad"
            inputMode="decimal"
            returnKeyType="done"
            autoFocus={!editingId}
            maxLength={15}
            accessibilityLabel="Amount"
            selectionColor={colors.primary}
            style={[
              styles.amountInput,
              {
                color: colors.text,
                fontSize: amountInput.length > 11 ? 24 : 34,
                lineHeight: amountInput.length > 11 ? 32 : 42,
              },
            ]}
          />
        </View>
        {errors.amount ? (
          <View style={styles.errorRow}>
            <Ionicons name="alert-circle-outline" size={14} color={colors.danger} />
            <AppText variant="caption" color={colors.danger} style={{ flex: 1 }}>
              {errors.amount}
            </AppText>
          </View>
        ) : (
          <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 6 }}>
            Tap {currency} to change currency. Each transaction keeps its own currency.
          </AppText>
        )}
        {errors.currency ? (
          <AppText variant="caption" color={colors.danger} style={{ marginTop: 4 }}>
            {errors.currency}
          </AppText>
        ) : null}
      </Card>

      <Input
        label="Expense name"
        required
        value={name}
        onChangeText={(text) => {
          setName(text);
          clearError('name');
        }}
        placeholder="e.g. Lunch with team, Metro card, Rent"
        leftIcon="create-outline"
        autoCapitalize="sentences"
        maxLength={120}
        error={errors.name}
        returnKeyType="next"
      />

      {/* Category grid */}
      <View>
        <View style={styles.sectionLabelRow}>
          <AppText variant="label">
            Category <AppText variant="label" color={colors.danger}>*</AppText>
          </AppText>
          {selectedCategoryMeta ? (
            <AppText variant="caption" color={colors.primary}>
              {selectedCategoryMeta.name} selected
            </AppText>
          ) : null}
        </View>
        <View style={styles.categoryGrid}>
          {categoryChoices.map((item) => {
            const selected = category === item.name;
            return (
              <Pressable
                key={item.name}
                onPress={() => {
                  setCategory(item.name);
                  clearError('category');
                }}
                accessibilityRole="button"
                accessibilityLabel={`Category ${item.name}`}
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.categoryTile,
                  {
                    backgroundColor: selected ? colors.primarySoft : colors.surface,
                    borderColor: selected ? colors.primary : colors.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                {selected ? (
                  <View style={styles.categoryCheck}>
                    <Ionicons name="checkmark-circle" size={17} color={colors.primary} />
                  </View>
                ) : null}
                <IconBadge icon={item.icon} color={item.color} size={38} iconSize={19} />
                <AppText
                  variant="caption"
                  center
                  numberOfLines={2}
                  color={selected ? colors.primaryDark : colors.text}
                  style={[styles.categoryName, selected ? { fontFamily: 'Manrope_700Bold' } : null]}
                >
                  {item.name}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        {errors.category ? (
          <View style={[styles.errorRow, { marginTop: 7 }]}>
            <Ionicons name="alert-circle-outline" size={14} color={colors.danger} />
            <AppText variant="caption" color={colors.danger} style={{ flex: 1 }}>
              {errors.category}
            </AppText>
          </View>
        ) : null}
      </View>

      <DateField
        label="Date"
        value={date}
        onPress={() => setCalendarOpen(true)}
        error={errors.date}
        hint={date === today ? 'Today' : undefined}
      />

      {/* Payment method */}
      <View>
        <AppText variant="label">
          Payment method <AppText variant="label" color={colors.danger}>*</AppText>
        </AppText>
        <View style={styles.methodWrap}>
          {PAYMENT_METHOD_OPTIONS.map((option) => {
            const selected = paymentMethod === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => {
                  setPaymentMethod(option.value);
                  clearError('paymentMethod');
                }}
                accessibilityRole="button"
                accessibilityLabel={`Payment method ${option.label}`}
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.methodChip,
                  {
                    backgroundColor: selected ? colors.primary : colors.surface,
                    borderColor: selected ? colors.primary : colors.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Ionicons name={option.icon} size={16} color={selected ? '#FFFFFF' : colors.textSecondary} />
                <AppText variant="smallMedium" color={selected ? '#FFFFFF' : colors.text}>
                  {option.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        {errors.paymentMethod ? (
          <View style={[styles.errorRow, { marginTop: 7 }]}>
            <Ionicons name="alert-circle-outline" size={14} color={colors.danger} />
            <AppText variant="caption" color={colors.danger} style={{ flex: 1 }}>
              {errors.paymentMethod}
            </AppText>
          </View>
        ) : null}
      </View>

      <Input
        label="Notes"
        value={notes}
        onChangeText={(text) => {
          setNotes(text);
          clearError('notes');
        }}
        placeholder="Optional details, e.g. split with friends"
        multiline
        maxLength={500}
        error={errors.notes}
        hint={`Optional · ${notes.length}/500`}
      />

      {editingId ? (
        <View style={[styles.deleteZone, { borderColor: colors.dangerSoft, backgroundColor: colors.surface }]}>
          <View style={{ flex: 1 }}>
            <AppText variant="title">Remove this expense</AppText>
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2, lineHeight: 17 }}>
              It will be removed from all totals, charts and reports.
            </AppText>
          </View>
          <Button
            label="Delete"
            variant="dangerOutline"
            size="sm"
            icon="trash-outline"
            fullWidth={false}
            onPress={() => void handleDelete()}
            loading={deleting}
            disabled={busy}
          />
        </View>
      ) : (
        <View style={[styles.tip, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="flash-outline" size={16} color={colors.primary} />
          <AppText variant="caption" color={colors.primaryDark} style={{ flex: 1, lineHeight: 18 }}>
            Tip: Date defaults to today, currency to your default ({defaultCurrency}) and payment method to your last used one. Change any of them in one tap.
          </AppText>
        </View>
      )}

      <SelectSheet
        visible={currencySheetOpen}
        onClose={() => setCurrencySheetOpen(false)}
        title="Choose currency"
        subtitle="The original currency is stored with this expense."
        options={CURRENCY_PICKER_OPTIONS}
        selectedValue={currency}
        onSelect={(value) => {
          setCurrency(value);
          clearError('currency');
        }}
        searchable
      />

      <CalendarModal
        visible={calendarOpen}
        value={date}
        onChange={(iso) => {
          if (iso) {
            setDate(iso);
            clearError('date');
          }
        }}
        onClose={() => setCalendarOpen(false)}
        title="Select expense date"
        maxDate={today}
      />
    </FormScreen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    footerRow: {
      flexDirection: 'row',
      gap: 10,
    },
    amountHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    amountRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    currencyPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 46,
      paddingHorizontal: 11,
      borderRadius: 14,
      borderWidth: 1,
    },
    amountInput: {
      flex: 1,
      fontFamily: 'Manrope_800ExtraBold',
      paddingVertical: 2,
      minWidth: 0,
    },
    errorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 6,
    },
    sectionLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
      gap: 8,
    },
    categoryGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    categoryTile: {
      width: '31.4%',
      minHeight: 82,
      borderRadius: 16,
      borderWidth: 1.4,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 5,
      paddingVertical: 9,
      gap: 5,
    },
    categoryCheck: {
      position: 'absolute',
      top: 5,
      right: 5,
    },
    categoryName: {
      lineHeight: 15,
    },
    methodWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 8,
    },
    methodChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 42,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 13,
      borderWidth: 1,
    },
    deleteZone: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 18,
      borderWidth: 1,
      marginTop: 4,
    },
    tip: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      padding: 12,
      borderRadius: 14,
    },
  });
}
