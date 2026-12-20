import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/contexts/ThemeProvider';
import { useToast } from '@/contexts/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import {
  useCreateRepayment,
  useDeleteLending,
  useDeleteRepayment,
  useLendingRecords,
  useRepayments,
  useUpdateRepayment,
} from '@/hooks/useLending';
import { getCurrency } from '@/lib/currencies';
import { formatDateLong, todayISO } from '@/lib/dates';
import {
  formatCurrency,
  formatPercent,
  roundMoney,
  sanitizeAmountInput,
  validateAmount,
} from '@/lib/format';
import {
  computeStatus,
  isOverdue,
  maxRepaymentAmount,
  repaymentsForRecord,
  statusLabel,
  totalRepaidForRecord,
} from '@/lib/lending';
import type { Repayment } from '@/lib/types';
import type { ThemeColors } from '@/theme/themes';
import { AppText } from '@/components/ui/AppText';
import { ActionIconButton, Avatar, Divider, SectionHeader } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { CalendarModal } from '@/components/ui/CalendarModal';
import { Card } from '@/components/ui/Card';
import { DateField } from '@/components/ui/DateField';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormErrorBanner, InfoBanner } from '@/components/ui/FormBits';
import { IconBadge } from '@/components/ui/IconBadge';
import { Input } from '@/components/ui/Input';
import { ErrorView, LoadingView, Screen, ScreenHeader } from '@/components/ui/Screen';
import { StatusPill } from '@/components/ui/StatusPill';

interface RepaymentErrors {
  amount?: string;
  date?: string;
  notes?: string;
}

export default function LendingDetailScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { showToast } = useToast();
  const confirm = useConfirm();
  const params = useLocalSearchParams<{ id?: string }>();
  const recordId = typeof params.id === 'string' ? params.id : '';
  const today = todayISO();

  const {
    data: records = [],
    isLoading: recordsLoading,
    isError: recordsError,
    error: recordsErrorObject,
    refetch: refetchRecords,
  } = useLendingRecords();
  const {
    data: repayments = [],
    isLoading: repaymentsLoading,
    isError: repaymentsError,
    refetch: refetchRepayments,
  } = useRepayments();

  const deleteLending = useDeleteLending();
  const createRepayment = useCreateRepayment();
  const updateRepayment = useUpdateRepayment();
  const deleteRepaymentMutation = useDeleteRepayment();

  const record = records.find((item) => item.id === recordId);
  const borrowed = record?.direction === 'borrowed';

  const [deletingRecord, setDeletingRecord] = useState(false);
  const [deletingRepaymentId, setDeletingRepaymentId] = useState<string | null>(null);

  const [repaymentModalOpen, setRepaymentModalOpen] = useState(false);
  const [repaymentCalendarOpen, setRepaymentCalendarOpen] = useState(false);
  const [editingRepayment, setEditingRepayment] = useState<Repayment | null>(null);
  const [repaymentAmount, setRepaymentAmount] = useState('');
  const [repaymentDate, setRepaymentDate] = useState(today);
  const [repaymentNotes, setRepaymentNotes] = useState('');
  const [repaymentErrors, setRepaymentErrors] = useState<RepaymentErrors>({});
  const [repaymentSubmitError, setRepaymentSubmitError] = useState<string | null>(null);
  const [savingRepayment, setSavingRepayment] = useState(false);

  const recordRepayments = useMemo(
    () => (record ? repaymentsForRecord(repayments, record.id) : []),
    [repayments, record],
  );
  const repaid = useMemo(
    () => (record ? totalRepaidForRecord(repayments, record.id) : 0),
    [repayments, record],
  );
  const outstanding = record ? Math.max(0, roundMoney(record.original_amount - repaid)) : 0;
  const progress =
    record && record.original_amount > 0
      ? Math.min(100, Math.max(0, (repaid / record.original_amount) * 100))
      : 0;
  const status = record ? computeStatus(record.original_amount, repaid) : 'pending';
  const overdue = record
    ? isOverdue(
        { status, expected_repayment_date: record.expected_repayment_date, outstanding_amount: outstanding },
        today,
      )
    : false;

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/lending');
  }, [router]);

  const openNewRepayment = () => {
    if (!record || outstanding <= 0) return;
    setEditingRepayment(null);
    setRepaymentAmount('');
    setRepaymentDate(today);
    setRepaymentNotes('');
    setRepaymentErrors({});
    setRepaymentSubmitError(null);
    setRepaymentModalOpen(true);
  };

  const openEditRepayment = (repayment: Repayment) => {
    setEditingRepayment(repayment);
    setRepaymentAmount(String(repayment.amount));
    setRepaymentDate(repayment.repayment_date);
    setRepaymentNotes(repayment.description ?? '');
    setRepaymentErrors({});
    setRepaymentSubmitError(null);
    setRepaymentModalOpen(true);
  };

  const closeRepaymentModal = () => {
    if (savingRepayment) return;
    setRepaymentModalOpen(false);
    setRepaymentCalendarOpen(false);
  };

  const allowedMaximum = record
    ? maxRepaymentAmount(record, repayments, editingRepayment?.id ?? null)
    : 0;

  const clearRepaymentError = (key: keyof RepaymentErrors) => {
    setRepaymentErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const handleSaveRepayment = async () => {
    if (!record || savingRepayment) return;
    setRepaymentSubmitError(null);
    const errors: RepaymentErrors = {};
    const base = validateAmount(repaymentAmount, 'Repayment amount');
    if (!base.valid) {
      errors.amount = base.error ?? 'Enter a valid repayment amount.';
    } else if (base.value != null) {
      const max = maxRepaymentAmount(record, repayments, editingRepayment?.id ?? null);
      if (max <= 0) {
        errors.amount = 'This record is already fully repaid.';
      } else if (base.value - max > 0.004) {
        errors.amount = editingRepayment
          ? `Maximum allowed is ${formatCurrency(max, record.currency)} (it includes this repayment).`
          : `Repayment cannot be more than the outstanding balance of ${formatCurrency(max, record.currency)}.`;
      }
    }
    if (!repaymentDate) errors.date = 'Choose a repayment date.';
    else if (repaymentDate > today) errors.date = 'The repayment date cannot be in the future.';
    if (repaymentNotes.length > 500) errors.notes = 'Notes must be 500 characters or less.';
    setRepaymentErrors(errors);
    if (Object.keys(errors).length > 0 || !base.value) return;

    setSavingRepayment(true);
    try {
      const payload = {
        amount: base.value,
        repayment_date: repaymentDate,
        description: repaymentNotes.trim() ? repaymentNotes.trim() : null,
      };
      if (editingRepayment) {
        await updateRepayment.mutateAsync({ id: editingRepayment.id, input: payload });
        showToast('Repayment updated.', 'success');
      } else {
        await createRepayment.mutateAsync({ lending_record_id: record.id, ...payload });
        showToast(
          outstanding - base.value <= 0.004 ? 'Full repayment recorded. Loan closed.' : 'Partial repayment recorded.',
          'success',
        );
      }
      setRepaymentModalOpen(false);
      setRepaymentCalendarOpen(false);
      setEditingRepayment(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save the repayment. Please try again.';
      setRepaymentSubmitError(message);
    } finally {
      setSavingRepayment(false);
    }
  };

  const handleDeleteRepayment = async (repayment: Repayment) => {
    if (!record) return;
    const ok = await confirm({
      title: 'Delete this repayment?',
      message: `${formatCurrency(repayment.amount, record.currency)} recorded on ${formatDateLong(repayment.repayment_date)} will be removed. The outstanding balance and status will be recalculated.`,
      confirmLabel: 'Delete repayment',
      cancelLabel: 'Keep it',
      destructive: true,
    });
    if (!ok) return;
    setDeletingRepaymentId(repayment.id);
    try {
      await deleteRepaymentMutation.mutateAsync(repayment.id);
      showToast('Repayment deleted. Balance updated.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not delete the repayment. Please try again.', 'error');
    } finally {
      setDeletingRepaymentId(null);
    }
  };

  const handleDeleteRecord = async () => {
    if (!record || deletingRecord) return;
    const ok = await confirm({
      title: 'Delete this lending record?',
      message:
        recordRepayments.length > 0
          ? `${record.person_name}'s record and its ${recordRepayments.length} ${recordRepayments.length === 1 ? 'repayment' : 'repayments'} will be permanently deleted. This cannot be undone.`
          : `${record.person_name}'s lending record will be permanently deleted. This cannot be undone.`,
      confirmLabel: 'Delete record',
      cancelLabel: 'Keep record',
      destructive: true,
    });
    if (!ok) return;
    setDeletingRecord(true);
    try {
      await deleteLending.mutateAsync(record.id);
      showToast('Lending record deleted.', 'success');
      leave();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not delete the lending record. Please try again.', 'error');
    } finally {
      setDeletingRecord(false);
    }
  };

  if (!record) {
    if (recordsLoading) {
      return (
        <Screen edges={['top', 'bottom']}>
          <ScreenHeader title="Lending details" fallbackRoute="/lending" />
          <LoadingView message="Loading lending record…" />
        </Screen>
      );
    }
    if (recordsError) {
      return (
        <Screen edges={['top', 'bottom']}>
          <ScreenHeader title="Lending details" fallbackRoute="/lending" />
          <ErrorView
            title="Could not load this record"
            message={recordsErrorObject instanceof Error ? recordsErrorObject.message : 'Check your connection and try again.'}
            onRetry={() => void refetchRecords()}
          />
        </Screen>
      );
    }
    return (
      <Screen edges={['top', 'bottom']}>
        <ScreenHeader title="Lending details" fallbackRoute="/lending" />
        <View style={{ padding: 20 }}>
          <Card>
            <EmptyState
              icon="hand-left-outline"
              title="Lending record not found"
              message="This record may have been deleted already."
              actionLabel="Back to lending"
              onAction={() => router.replace('/lending')}
            />
          </Card>
        </View>
      </Screen>
    );
  }

  if ((repaymentsLoading && repayments.length === 0) || (repaymentsError && repayments.length === 0)) {
    return (
      <Screen edges={['top', 'bottom']}>
        <ScreenHeader title="Lending details" subtitle={record.person_name} fallbackRoute="/lending" />
        {repaymentsError ? (
          <ErrorView
            title="Could not load repayments"
            message="Repayment history is needed to calculate the outstanding balance. Check your connection and try again."
            onRetry={() => {
              void refetchRepayments();
              void refetchRecords();
            }}
          />
        ) : (
          <LoadingView message="Loading repayments…" />
        )}
      </Screen>
    );
  }

  const currencyInfo = getCurrency(record.currency);
  const expectedLabel = record.expected_repayment_date
    ? formatDateLong(record.expected_repayment_date)
    : 'Not set';

  const setQuickAmount = (value: number) => {
    if (!record) return;
    setRepaymentAmount(sanitizeAmountInput(String(value)));
    clearRepaymentError('amount');
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader
        title="Lending details"
        subtitle={record.person_name}
        fallbackRoute="/lending"
        right={
          <ActionIconButton
            icon="create-outline"
            onPress={() => router.push(`/lending/form?id=${record.id}` as never)}
            accessibilityLabel="Edit lending record"
            color={colors.primary}
            backgroundColor={colors.primarySoft}
          />
        }
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {overdue ? (
          <View style={{ marginBottom: 12 }}>
            <InfoBanner
              tone="warning"
              message={`Repayment was expected on ${expectedLabel}. It is overdue by the expected date you set.`}
            />
          </View>
        ) : null}

        {repaymentsError ? (
          <View style={{ marginBottom: 12 }}>
            <InfoBanner tone="warning" message="Repayment history could not be refreshed. Amounts may be out of date until you retry." />
          </View>
        ) : null}

        <Card>
          <View style={styles.personRow}>
            <Avatar name={record.person_name} size={54} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="h2" numberOfLines={2}>
                {record.person_name}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 3 }}>
                {statusLabel(status)} · {record.currency}
              </AppText>
            </View>
            <StatusPill status={status} overdue={overdue} />
          </View>

          {record.description ? (
            <View style={[styles.notesBox, { backgroundColor: colors.surfaceMuted }]}>
              <Ionicons name="document-text-outline" size={16} color={colors.textSecondary} />
              <AppText variant="small" color={colors.textSecondary} style={{ flex: 1, lineHeight: 20 }}>
                {record.description}
              </AppText>
            </View>
          ) : null}

          <View style={styles.amountBlock}>
            <AppText variant="caption" color={colors.textSecondary}>
              {status === 'repaid' ? 'Fully repaid · outstanding balance' : 'Outstanding balance'}
            </AppText>
            <AppText
              variant="h1"
              color={status === 'repaid' ? colors.success : colors.text}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              style={{ marginTop: 2 }}
            >
              {formatCurrency(outstanding, record.currency)}
            </AppText>
          </View>

          <View style={[styles.progressTrack, { backgroundColor: colors.track }]}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${progress}%`,
                  backgroundColor: status === 'repaid' ? colors.success : colors.primary,
                },
              ]}
            />
          </View>
          <View style={styles.progressLabels}>
            <AppText variant="caption" color={colors.textSecondary}>
              {formatCurrency(repaid, record.currency)} repaid
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              of {formatCurrency(record.original_amount, record.currency)} · {formatPercent(progress, 0)}
            </AppText>
          </View>

          <Divider />

          <View style={styles.metricsGrid}>
            <View style={[styles.metricTile, { backgroundColor: colors.surfaceMuted }]}>
              <AppText variant="caption" color={colors.textSecondary}>{borrowed ? 'Amount received' : 'Amount lent'}</AppText>
              <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                {formatCurrency(record.original_amount, record.currency)}
              </AppText>
            </View>
            <View style={[styles.metricTile, { backgroundColor: colors.surfaceMuted }]}>
              <AppText variant="caption" color={colors.textSecondary}>Repaid so far</AppText>
              <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                {formatCurrency(repaid, record.currency)}
              </AppText>
            </View>
            <View style={[styles.metricTile, { backgroundColor: colors.primarySoft }]}>
              <AppText variant="caption" color={colors.primaryDark}>Still outstanding</AppText>
              <AppText variant="title" color={colors.primaryDark} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                {formatCurrency(outstanding, record.currency)}
              </AppText>
            </View>
            <View style={[styles.metricTile, { backgroundColor: colors.surfaceMuted }]}>
              <AppText variant="caption" color={colors.textSecondary}>Currency</AppText>
              <AppText variant="title" numberOfLines={1} style={{ marginTop: 2 }}>
                {record.currency} · {currencyInfo.symbol}
              </AppText>
            </View>
          </View>

          <View style={[styles.dateRows, { borderTopColor: colors.border }]}>
            <View style={styles.dateRow}>
              <Ionicons name="calendar-outline" size={17} color={colors.textMuted} />
              <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
                {borrowed ? 'Received on' : 'Lent on'}
              </AppText>
              <AppText variant="smallMedium">{formatDateLong(record.lent_date)}</AppText>
            </View>
            <View style={styles.dateRow}>
              <Ionicons name="time-outline" size={17} color={overdue ? colors.danger : colors.textMuted} />
              <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
                Expected repayment
              </AppText>
              <AppText variant="smallMedium" color={overdue ? colors.danger : colors.text}>
                {expectedLabel}
              </AppText>
            </View>
            {status === 'repaid' ? (
              <View style={styles.dateRow}>
                <Ionicons name="checkmark-circle-outline" size={17} color={colors.success} />
                <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
                  Status
                </AppText>
                <AppText variant="smallMedium" color={colors.success}>
                  Fully repaid
                </AppText>
              </View>
            ) : null}
          </View>
        </Card>

        <View style={styles.actionsRow}>
          <View style={{ flex: 1.5 }}>
            <Button
              label={outstanding <= 0 ? 'Fully repaid' : 'Record repayment'}
              icon={outstanding <= 0 ? 'checkmark-circle-outline' : 'add-circle-outline'}
              onPress={openNewRepayment}
              disabled={outstanding <= 0 || deletingRecord}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label="Edit"
              icon="create-outline"
              variant="outline"
              onPress={() => router.push(`/lending/form?id=${record.id}` as never)}
              disabled={deletingRecord}
            />
          </View>
        </View>

        <Button
          label="Delete record"
          icon="trash-outline"
          variant="dangerOutline"
          size="sm"
          onPress={() => void handleDeleteRecord()}
          loading={deletingRecord}
          disabled={deletingRecord}
          style={{ marginTop: 10 }}
        />

        <Card style={{ marginTop: 16 }}>
          <SectionHeader title="Repayment history" />
          <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: -6, marginBottom: 10 }}>
            {recordRepayments.length === 0
              ? borrowed
                ? 'No payments made back yet.'
                : 'No money received back yet.'
              : `${recordRepayments.length} ${recordRepayments.length === 1 ? 'repayment' : 'repayments'} · ${formatCurrency(repaid, record.currency)} ${borrowed ? 'paid back' : 'received'}`}
          </AppText>

          {recordRepayments.length === 0 ? (
            <EmptyState
              compact
              icon="arrow-down-circle-outline"
              title="No repayments yet"
              message={
                outstanding > 0
                  ?             borrowed
              ? 'When you pay money back, record it here as a partial or full repayment.'
              : 'When you receive money back, record it here as a partial or full repayment.'
                  : 'This loan is fully repaid.'
              }
              actionLabel={outstanding > 0 ? 'Record repayment' : undefined}
              onAction={outstanding > 0 ? openNewRepayment : undefined}
            />
          ) : (
            recordRepayments.map((repayment, index) => (
              <View key={repayment.id}>
                <View style={styles.repaymentRow}>
                  <IconBadge icon="arrow-down-outline" color={colors.success} size={38} iconSize={18} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="title" numberOfLines={1}>
                      {formatCurrency(repayment.amount, record.currency)}
                    </AppText>
                    <AppText variant="caption" color={colors.textSecondary} numberOfLines={2} style={{ marginTop: 1 }}>
                      {formatDateLong(repayment.repayment_date)}
                      {repayment.description ? ` · ${repayment.description}` : ''}
                    </AppText>
                  </View>
                  <Pressable
                    onPress={() => openEditRepayment(repayment)}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit repayment of ${formatCurrency(repayment.amount, record.currency)}`}
                    hitSlop={4}
                    style={({ pressed }) => [
                      styles.rowIconButton,
                      { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.65 : 1 },
                    ]}
                  >
                    <Ionicons name="create-outline" size={17} color={colors.textSecondary} />
                  </Pressable>
                  <Pressable
                    onPress={() => void handleDeleteRepayment(repayment)}
                    disabled={deletingRepaymentId === repayment.id || deletingRecord}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete repayment of ${formatCurrency(repayment.amount, record.currency)}`}
                    hitSlop={4}
                    style={({ pressed }) => [
                      styles.rowIconButton,
                      { backgroundColor: colors.dangerSoft, opacity: pressed ? 0.65 : 1 },
                    ]}
                  >
                    {deletingRepaymentId === repayment.id ? (
                      <ActivityIndicator size="small" color={colors.danger} />
                    ) : (
                      <Ionicons name="trash-outline" size={17} color={colors.danger} />
                    )}
                  </Pressable>
                </View>
                {index < recordRepayments.length - 1 ? <Divider /> : null}
              </View>
            ))
          )}
        </Card>

        <AppText variant="caption" color={colors.textMuted} center style={{ marginTop: 16, lineHeight: 17 }}>
          Lending records are kept separate from expenses, so they never change your spending totals or analytics.
        </AppText>
      </ScrollView>

      {/* Record / edit repayment sheet. It hides while the calendar is open. */}
      <Modal
        visible={repaymentModalOpen && !repaymentCalendarOpen}
        transparent
        animationType="slide"
        onRequestClose={closeRepaymentModal}
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          style={[styles.modalRoot, { backgroundColor: colors.overlay }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={closeRepaymentModal} accessibilityLabel="Close repayment form" />
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: colors.surface,
                paddingBottom: Math.max(insets.bottom, 16),
                shadowColor: colors.shadow,
              },
            ]}
          >
            <View style={[styles.sheetHandle, { backgroundColor: colors.border }]} />
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <AppText variant="h3">{editingRepayment ? 'Edit repayment' : 'Record repayment'}</AppText>
                <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }}>
                  {record.person_name} · {record.currency}
                </AppText>
              </View>
              <Pressable
                onPress={closeRepaymentModal}
                accessibilityRole="button"
                accessibilityLabel="Close repayment form"
                hitSlop={8}
                style={({ pressed }) => [
                  styles.closeButton,
                  { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={[styles.modalSummary, { backgroundColor: colors.primarySoft }]}>
                <View style={{ flex: 1 }}>
                  <AppText variant="caption" color={colors.primaryDark}>
                    {editingRepayment ? 'Maximum allowed (includes this repayment)' : 'Outstanding balance'}
                  </AppText>
                  <AppText variant="h3" color={colors.primaryDark} style={{ marginTop: 2 }}>
                    {formatCurrency(allowedMaximum, record.currency)}
                  </AppText>
                </View>
                <Ionicons name="wallet-outline" size={22} color={colors.primary} />
              </View>

              <FormErrorBanner message={repaymentSubmitError} />

              <View>
                <Input
                  label="Repayment amount"
                  required
                  value={repaymentAmount}
                  onChangeText={(text) => {
                    setRepaymentAmount(sanitizeAmountInput(text));
                    clearRepaymentError('amount');
                    if (repaymentSubmitError) setRepaymentSubmitError(null);
                  }}
                  onBlur={() => {
                    if (repaymentAmount.endsWith('.')) setRepaymentAmount(repaymentAmount.slice(0, -1));
                  }}
                  placeholder="0.00"
                  keyboardType="decimal-pad"
                  inputMode="decimal"
                  leftPrefix={currencyInfo.symbol}
                  autoFocus={!editingRepayment}
                  maxLength={15}
                  error={repaymentErrors.amount}
                  hint={
                    editingRepayment
                      ? `Original amount: ${formatCurrency(editingRepayment.amount, record.currency)}.`
                      : 'Enter a part of the balance, or use a quick amount below.'
                  }
                />
                <View style={styles.quickRow}>
                  <Pressable
                    onPress={() => setQuickAmount(allowedMaximum)}
                    disabled={allowedMaximum <= 0}
                    accessibilityRole="button"
                    accessibilityLabel={editingRepayment ? 'Use maximum allowed amount' : 'Use full outstanding amount'}
                    style={({ pressed }) => [
                      styles.quickChip,
                      { backgroundColor: colors.primarySoft, opacity: allowedMaximum <= 0 ? 0.4 : pressed ? 0.7 : 1 },
                    ]}
                  >
                    <AppText variant="smallMedium" color={colors.primaryDark}>
                      {editingRepayment ? 'Full remaining' : 'Full outstanding'}
                    </AppText>
                  </Pressable>
                  <Pressable
                    onPress={() => setQuickAmount(Math.min(allowedMaximum, Math.max(0.01, roundMoney(allowedMaximum / 2))))}
                    disabled={allowedMaximum <= 0.01}
                    accessibilityRole="button"
                    accessibilityLabel="Use half of the remaining amount"
                    style={({ pressed }) => [
                      styles.quickChip,
                      { backgroundColor: colors.surfaceMuted, opacity: allowedMaximum <= 0.01 ? 0.4 : pressed ? 0.7 : 1 },
                    ]}
                  >
                    <AppText variant="smallMedium" color={colors.textSecondary}>
                      Half
                    </AppText>
                  </Pressable>
                </View>
              </View>

              <DateField
                label="Repayment date"
                value={repaymentDate}
                onPress={() => setRepaymentCalendarOpen(true)}
                error={repaymentErrors.date}
                hint={repaymentDate === today ? 'Today' : undefined}
              />

              <Input
                label="Notes"
                value={repaymentNotes}
                onChangeText={(text) => {
                  setRepaymentNotes(text);
                  clearRepaymentError('notes');
                }}
                placeholder="Optional, e.g. UPI transfer"
                multiline
                maxLength={500}
                error={repaymentErrors.notes}
                hint={`Optional · ${repaymentNotes.length}/500`}
              />

              <View style={styles.modalActions}>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Cancel"
                    variant="outline"
                    onPress={closeRepaymentModal}
                    disabled={savingRepayment}
                  />
                </View>
                <View style={{ flex: 1.5 }}>
                  <Button
                    label={editingRepayment ? 'Update repayment' : 'Record repayment'}
                    icon="checkmark"
                    onPress={() => void handleSaveRepayment()}
                    loading={savingRepayment}
                    disabled={savingRepayment}
                  />
                </View>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <CalendarModal
        visible={repaymentCalendarOpen}
        value={repaymentDate}
        onChange={(iso) => {
          if (iso) {
            setRepaymentDate(iso);
            clearRepaymentError('date');
          }
        }}
        onClose={() => setRepaymentCalendarOpen(false)}
        title="Select repayment date"
        maxDate={today}
      />
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: {
      paddingHorizontal: 18,
      paddingTop: 2,
      paddingBottom: 36,
      width: '100%',
      maxWidth: 680,
      alignSelf: 'center',
    },
    personRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    notesBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      padding: 12,
      borderRadius: 14,
      marginTop: 14,
    },
    amountBlock: {
      marginTop: 18,
    },
    progressTrack: {
      height: 9,
      borderRadius: 5,
      overflow: 'hidden',
      marginTop: 12,
    },
    progressFill: {
      height: '100%',
      borderRadius: 5,
    },
    progressLabels: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginTop: 7,
      marginBottom: 16,
    },
    metricsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: 8,
      marginTop: 14,
    },
    metricTile: {
      width: '48.5%',
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      minHeight: 62,
    },
    dateRows: {
      marginTop: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      paddingTop: 6,
    },
    dateRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 38,
    },
    actionsRow: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 14,
    },
    repaymentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 10,
      minHeight: 60,
    },
    rowIconButton: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalRoot: {
      flex: 1,
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    modalSheet: {
      width: '100%',
      maxWidth: 560,
      maxHeight: '92%',
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingTop: 10,
      shadowOffset: { width: 0, height: -8 },
      shadowOpacity: 0.18,
      shadowRadius: 24,
      elevation: 18,
    },
    sheetHandle: {
      width: 42,
      height: 4,
      borderRadius: 2,
      alignSelf: 'center',
      marginBottom: 10,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      paddingHorizontal: 20,
      paddingBottom: 10,
    },
    closeButton: {
      width: 36,
      height: 36,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalContent: {
      paddingHorizontal: 20,
      paddingBottom: 10,
      gap: 15,
    },
    modalSummary: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 13,
      borderRadius: 16,
    },
    quickRow: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 9,
    },
    quickChip: {
      paddingHorizontal: 13,
      minHeight: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalActions: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 2,
    },
  });
}
