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
import { useCreateLending, useLendingRecords, useRepayments, useUpdateLending } from '@/hooks/useLending';
import { getCurrency, CURRENCY_PICKER_OPTIONS } from '@/lib/currencies';
import { todayISO } from '@/lib/dates';
import { formatCurrency, sanitizeAmountInput, validateAmount } from '@/lib/format';
import { statusLabel, totalRepaidForRecord, computeStatus } from '@/lib/lending';
import type { LendingInput, LendingStatus } from '@/lib/types';
import type { ThemeColors } from '@/theme/themes';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { CalendarModal } from '@/components/ui/CalendarModal';
import { Card } from '@/components/ui/Card';
import { DateField } from '@/components/ui/DateField';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormErrorBanner, InfoBanner } from '@/components/ui/FormBits';
import { Input } from '@/components/ui/Input';
import { FormScreen, LoadingView, Screen, ScreenHeader } from '@/components/ui/Screen';
import { SelectSheet } from '@/components/ui/SelectSheet';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { StatusPill } from '@/components/ui/StatusPill';

interface LendingErrors {
  name?: string;
  amount?: string;
  date?: string;
  expected?: string;
  notes?: string;
  currency?: string;
}

interface Snapshot {
  direction: 'lent' | 'borrowed';
  name: string;
  amountInput: string;
  currency: string;
  lentDate: string;
  expectedDate: string | null;
  notes: string;
}

function snapshotOf(values: Snapshot): string {
  return JSON.stringify(values);
}

export default function LendingFormScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; direction?: string }>();
  const editingId = typeof params.id === 'string' && params.id.length > 0 ? params.id : undefined;
  const initialDirection = params.direction === 'borrowed' ? 'borrowed' : 'lent';

  const { profile } = useAuth();
  const { showToast } = useToast();
  const confirm = useConfirm();
  const { data: records = [], isLoading } = useLendingRecords();
  const { data: repayments = [] } = useRepayments();
  const createLending = useCreateLending();
  const updateLending = useUpdateLending();

  const editing = editingId ? records.find((record) => record.id === editingId) : undefined;
  const today = todayISO();
  const defaultCurrency = profile?.default_currency ?? 'INR';

  const [direction, setDirection] = useState<'lent' | 'borrowed'>(initialDirection);
  const [name, setName] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency);
  const [lentDate, setLentDate] = useState(today);
  const [expectedDate, setExpectedDate] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<LendingErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [hydratedId, setHydratedId] = useState<string | null>(null);
  const [initialSnapshot, setInitialSnapshot] = useState(() =>
    snapshotOf({
      direction: initialDirection,
      name: '',
      amountInput: '',
      currency: defaultCurrency,
      lentDate: today,
      expectedDate: null,
      notes: '',
    }),
  );
  const [calendarTarget, setCalendarTarget] = useState<'lent' | 'expected' | null>(null);
  const [currencySheetOpen, setCurrencySheetOpen] = useState(false);

  useEffect(() => {
    if (!editingId || !editing || hydratedId === editing.id) return;
    const loadedAmount = String(editing.original_amount);
    setDirection(editing.direction === 'borrowed' ? 'borrowed' : 'lent');
    setName(editing.person_name);
    setAmountInput(loadedAmount);
    setCurrency(editing.currency);
    setLentDate(editing.lent_date);
    setExpectedDate(editing.expected_repayment_date);
    setNotes(editing.description ?? '');
    setInitialSnapshot(
      snapshotOf({
        direction: editing.direction === 'borrowed' ? 'borrowed' : 'lent',
        name: editing.person_name,
        amountInput: loadedAmount,
        currency: editing.currency,
        lentDate: editing.lent_date,
        expectedDate: editing.expected_repayment_date,
        notes: editing.description ?? '',
      }),
    );
    setHydratedId(editing.id);
  }, [editingId, editing, hydratedId]);

  const repaidAmount = useMemo(
    () => (editing ? totalRepaidForRecord(repayments, editing.id) : 0),
    [editing, repayments],
  );

  const dirty =
    snapshotOf({ direction, name, amountInput, currency, lentDate, expectedDate, notes }) !== initialSnapshot;

  const clearError = (key: keyof LendingErrors) => {
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/lending');
  }, [router]);

  const handleCancel = async () => {
    if (submitting) return;
    if (dirty) {
      const discard = await confirm({
        title: 'Discard changes?',
        message: editing
          ? 'Your changes to this lending record will not be saved.'
          : 'The details you entered will be lost.',
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
        destructive: true,
      });
      if (!discard) return;
    }
    leave();
  };

  const validate = (): { valid: boolean; input: LendingInput | null } => {
    const next: LendingErrors = {};
    const cleanName = name.trim();
    if (!cleanName) next.name = "Person's name is required.";
    else if (cleanName.length > 120) next.name = "Person's name must be 120 characters or less.";

    const amountResult = validateAmount(amountInput, 'Amount lent');
    if (!amountResult.valid) next.amount = amountResult.error ?? 'Enter a valid amount.';
    else if (editing && amountResult.value != null && amountResult.value + 0.004 < repaidAmount) {
      next.amount = `Amount lent cannot be less than the ${formatCurrency(repaidAmount, editing.currency)} already repaid.`;
    }

    if (!CURRENCY_PICKER_OPTIONS.some((option) => option.value === currency)) {
      next.currency = 'Choose a supported currency.';
    } else if (editing && repaidAmount > 0 && currency !== editing.currency) {
      next.currency = 'Currency cannot be changed after repayments are recorded. You can delete those repayments first.';
    }
    if (!lentDate) next.date = 'Choose the lending date.';
    else if (lentDate > today) next.date = 'The lending date cannot be in the future.';
    if (expectedDate) {
      if (expectedDate < lentDate) next.expected = 'Expected repayment date cannot be before the lending date.';
    }
    if (notes.length > 500) next.notes = 'Notes must be 500 characters or less.';

    setErrors(next);
    if (Object.keys(next).length > 0 || !amountResult.value) return { valid: false, input: null };
    return {
      valid: true,
      input: {
        direction,
        person_name: cleanName,
        original_amount: amountResult.value,
        currency,
        lent_date: lentDate,
        expected_repayment_date: expectedDate || null,
        description: notes.trim() ? notes.trim() : null,
      },
    };
  };

  const handleSave = async () => {
    setSubmitError(null);
    if (submitting) return;
    const result = validate();
    if (!result.valid || !result.input) {
      showToast('Please fix the highlighted fields.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (editingId) {
        await updateLending.mutateAsync({ id: editingId, input: result.input });
        showToast('Lending record updated.', 'success');
      } else {
        await createLending.mutateAsync(result.input);
        showToast('Lending record added.', 'success');
      }
      setInitialSnapshot(snapshotOf({ direction, name, amountInput, currency, lentDate, expectedDate, notes }));
      leave();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save the lending record. Please try again.';
      setSubmitError(message);
      showToast(message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (editingId && !editing) {
    if (isLoading) {
      return (
        <Screen edges={['top', 'bottom']}>
          <ScreenHeader title="Edit lending record" onBack={leave} fallbackRoute="/lending" />
          <LoadingView message="Loading lending record…" />
        </Screen>
      );
    }
    return (
      <FormScreen edges={['top', 'bottom']}>
        <ScreenHeader title="Edit lending record" onBack={leave} fallbackRoute="/lending" />
        <Card>
          <EmptyState
            icon="hand-left-outline"
            title="Lending record not found"
            message="This record may have been deleted. Go back to see your current lending records."
            actionLabel="Back to lending"
            onAction={() => router.replace('/lending')}
          />
        </Card>
      </FormScreen>
    );
  }

  if (editingId && !hydratedId) {
    return (
      <Screen edges={['top', 'bottom']}>
        <ScreenHeader title="Edit lending record" onBack={leave} fallbackRoute="/lending" />
        <LoadingView message="Loading lending record…" />
      </Screen>
    );
  }

  const currencyInfo = getCurrency(currency);
  const currentStatus: LendingStatus | null = editing
    ? computeStatus(Number(amountInput) || editing.original_amount, repaidAmount)
    : null;

  return (
    <FormScreen
      edges={['top', 'bottom']}
      footer={
        <View style={styles.footerRow}>
          <View style={{ flex: 1 }}>
            <Button label="Cancel" variant="outline" onPress={() => void handleCancel()} disabled={submitting} />
          </View>
          <View style={{ flex: 1.55 }}>
            <Button
              label={editingId ? 'Save changes' : 'Save record'}
              icon="checkmark"
              onPress={() => void handleSave()}
              loading={submitting}
              disabled={submitting}
            />
          </View>
        </View>
      }
    >
      <ScreenHeader
        title={editingId ? 'Edit lending record' : 'Add lending record'}
        subtitle={
          editingId
            ? 'Update the details. Repayments are managed on the record page.'
            : direction === 'lent'
              ? 'Record money you gave to someone and expect to get back.'
              : 'Record money a friend gave you that you will pay back.'
        }
        onBack={() => void handleCancel()}
        fallbackRoute="/lending"
      />

      <FormErrorBanner message={submitError} />

      <View style={{ marginBottom: 4 }}>
        <AppText variant="micro" color={colors.textMuted} style={{ marginBottom: 8 }}>
          DIRECTION
        </AppText>
        <SegmentedControl<'lent' | 'borrowed'>
          options={[
            { label: 'I lent money', value: 'lent' },
            { label: 'I borrowed', value: 'borrowed' },
          ]}
          value={direction}
          onChange={setDirection}
        />
        <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 8, lineHeight: 17 }}>
          {direction === 'lent'
            ? 'Money you gave to a friend. Repayments reduce what they owe you.'
            : 'Money a friend gave you. Repayments reduce what you owe them.'}
        </AppText>
      </View>

      {editing ? (
        <Card variant="muted" padding={14}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <AppText variant="caption" color={colors.textSecondary}>
                Current status
              </AppText>
              <AppText variant="title" style={{ marginTop: 2 }}>
                {statusLabel(currentStatus ?? editing.status)}
              </AppText>
            </View>
            <StatusPill status={currentStatus ?? editing.status} />
          </View>
          <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 8, lineHeight: 18 }}>
            {formatCurrency(repaidAmount, editing.currency)} repaid so far. The lent amount cannot be lower than this; the status and outstanding balance update automatically.
          </AppText>
        </Card>
      ) : (
        <InfoBanner
          tone="info"
          message="A new record starts as Pending. As you record repayments, it becomes Partially repaid and then Repaid."
        />
      )}

      <Input
        label="Person's name"
        required
        value={name}
        onChangeText={(text) => {
          setName(text);
          clearError('name');
        }}
        placeholder="e.g. Rohan Mehta"
        leftIcon="person-outline"
        autoCapitalize="words"
        autoComplete="name"
        maxLength={120}
        error={errors.name}
      />

      <Card padding={16}>
        <View style={styles.amountHeader}>
          <AppText variant="micro" color={colors.textMuted}>
            {direction === 'lent' ? 'AMOUNT LENT' : 'AMOUNT RECEIVED'}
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
            accessibilityLabel={direction === 'lent' ? 'Amount lent' : 'Amount received'}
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
            {editing
              ? 'Original amount. Changing it recalculates the outstanding balance.'
              : 'Use the same currency you lent. Repayments will use this currency.'}
          </AppText>
        )}
        {errors.currency ? (
          <AppText variant="caption" color={colors.danger} style={{ marginTop: 4 }}>
            {errors.currency}
          </AppText>
        ) : null}
      </Card>

      <DateField
        label={direction === 'lent' ? 'Date lent' : 'Date received'}
        value={lentDate}
        onPress={() => setCalendarTarget('lent')}
        error={errors.date}
        hint={lentDate === today ? 'Today' : undefined}
      />

      <DateField
        label="Expected repayment date"
        value={expectedDate}
        placeholder="Not set"
        onPress={() => setCalendarTarget('expected')}
        error={errors.expected}
        hint="Optional. Used to highlight overdue repayments."
        optional
      />

      <Input
        label="Reason or notes"
        value={notes}
        onChangeText={(text) => {
          setNotes(text);
          clearError('notes');
        }}
        placeholder="Optional, e.g. Emergency medical help"
        multiline
        maxLength={500}
        error={errors.notes}
        hint={`Optional · ${notes.length}/500`}
      />

      <SelectSheet
        visible={currencySheetOpen}
        onClose={() => setCurrencySheetOpen(false)}
        title="Choose currency"
        subtitle="Repayments for this record use the same currency."
        options={CURRENCY_PICKER_OPTIONS}
        selectedValue={currency}
        onSelect={(value) => {
          setCurrency(value);
          clearError('currency');
        }}
        searchable
      />

      <CalendarModal
        visible={calendarTarget !== null}
        value={calendarTarget === 'lent' ? lentDate : expectedDate}
        onChange={(iso) => {
          if (calendarTarget === 'lent') {
            if (!iso) return;
            setLentDate(iso);
            clearError('date');
            if (expectedDate && expectedDate < iso) setExpectedDate(iso);
            clearError('expected');
          } else {
            setExpectedDate(iso || null);
            clearError('expected');
          }
        }}
        onClose={() => setCalendarTarget(null)}
        title={calendarTarget === 'lent' ? (direction === 'lent' ? 'Select lending date' : 'Select received date') : 'Select expected repayment date'}
        maxDate={calendarTarget === 'lent' ? today : null}
        minDate={calendarTarget === 'expected' ? lentDate : null}
        allowClear={calendarTarget === 'expected'}
        clearLabel="No date"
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
  });
}
