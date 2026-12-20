import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeProvider';
import { useLendingRecords, useRepayments } from '@/hooks/useLending';
import { formatDateLong, todayISO } from '@/lib/dates';
import { formatCurrency, formatPercent } from '@/lib/format';
import {
  isOverdue,
  repaymentsForRecord,
  sortLendingRecords,
  summarizeLendingByCurrency,
  totalRepaidForRecord,
} from '@/lib/lending';
import type { LendingRecord, Repayment } from '@/lib/types';
import type { ThemeColors } from '@/theme/themes';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/BrandMark';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { ErrorView, LoadingView, Screen, ScreenHeader } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { StatusPill } from '@/components/ui/StatusPill';

type LendingTab = 'all' | 'pending' | 'completed';

interface LendingCardProps {
  record: LendingRecord;
  repayments: Repayment[];
  onPress: () => void;
  today: string;
}

function LendingCard({ record, repayments, onPress, today }: LendingCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const borrowed = record.direction === 'borrowed';
  const repaid = totalRepaidForRecord(repayments, record.id);
  const outstanding = Math.max(0, record.original_amount - repaid);
  const progress = record.original_amount > 0 ? Math.min(100, Math.max(0, (repaid / record.original_amount) * 100)) : 0;
  const overdue = isOverdue(
    { status: record.status, expected_repayment_date: record.expected_repayment_date, outstanding_amount: outstanding },
    today,
  );
  const expectedLabel = record.expected_repayment_date
    ? `Expected ${formatDateLong(record.expected_repayment_date)}`
    : 'No expected date';

  return (
    <Card onPress={onPress} padding={14} style={{ marginBottom: 10 }} accessibilityLabel={`${record.person_name}, outstanding ${formatCurrency(outstanding, record.currency)}`}>
      <View style={styles.recordTop}>
        <Avatar name={record.person_name} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="title" numberOfLines={1}>
            {record.person_name}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ marginTop: 2 }}>
            {borrowed ? 'Received' : 'Lent'} {formatDateLong(record.lent_date)} · {record.currency}
          </AppText>
        </View>
        <StatusPill status={record.status} overdue={overdue} />
      </View>

      <View style={styles.recordAmounts}>
        <View style={{ flex: 1 }}>
          <AppText variant="caption" color={colors.textMuted}>
            {record.status === 'repaid' ? 'Fully repaid' : 'Outstanding'}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <View style={[styles.directionBadge, { backgroundColor: borrowed ? colors.warningSoft : colors.primarySoft }]}>
              <AppText variant="caption" color={borrowed ? '#B45309' : colors.primaryDark} style={{ fontFamily: 'Manrope_700Bold' }}>
                {borrowed ? 'Borrowed' : 'Lent'}
              </AppText>
            </View>
          </View>
          <AppText variant="amountSmall" color={record.status === 'repaid' ? colors.success : colors.text} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>
            {formatCurrency(outstanding, record.currency)}
          </AppText>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <AppText variant="caption" color={colors.textMuted}>
            Original amount
          </AppText>
          <AppText variant="smallMedium" numberOfLines={1}>
            {formatCurrency(record.original_amount, record.currency)}
          </AppText>
        </View>
      </View>

      <View style={[styles.progressTrack, { backgroundColor: colors.track }]}>
        <View
          style={[
            styles.progressFill,
            {
              width: `${progress}%`,
              backgroundColor: record.status === 'repaid' ? colors.success : colors.primary,
            },
          ]}
        />
      </View>
      <View style={styles.recordMeta}>
        <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1 }}>
          {record.status === 'repaid'
            ? `Completed · ${formatPercent(progress, 0)} repaid`
            : `${formatCurrency(repaid, record.currency)} repaid · ${formatPercent(progress, 0)}`}
        </AppText>
        <AppText variant="caption" color={overdue ? colors.danger : colors.textMuted} numberOfLines={1}>
          {record.status === 'repaid' ? 'Closed' : expectedLabel}
        </AppText>
      </View>
    </Card>
  );
}

export default function LendingListScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const params = useLocalSearchParams<{ direction?: string }>();
  const { profile } = useAuth();
  const defaultCurrency = profile?.default_currency ?? 'INR';
  const today = todayISO();

  const initialDirection = params.direction === 'borrowed' ? 'borrowed' : params.direction === 'lent' ? 'lent' : 'all';
  const [directionFilter, setDirectionFilter] = useState<'all' | 'lent' | 'borrowed'>(initialDirection);

  const {
    data: records = [],
    isLoading: recordsLoading,
    isError: recordsError,
    error: recordsErrorObject,
    refetch: refetchRecords,
  } = useLendingRecords();
  const {
    data: repayments = [],
    isError: repaymentsError,
    refetch: refetchRepayments,
  } = useRepayments();

  const [tab, setTab] = useState<LendingTab>('all');
  const [search, setSearch] = useState('');

  const summaryRecords = useMemo(
    () =>
      directionFilter === 'all'
        ? records
        : records.filter((record) => (record.direction || 'lent') === directionFilter),
    [records, directionFilter],
  );

  const summaries = useMemo(
    () => summarizeLendingByCurrency(summaryRecords, repayments, [defaultCurrency], directionFilter === 'all' ? undefined : directionFilter),
    [summaryRecords, repayments, defaultCurrency, directionFilter],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let rows = sortLendingRecords(records);
    if (directionFilter !== 'all') rows = rows.filter((record) => (record.direction || 'lent') === directionFilter);
    if (tab === 'pending') rows = rows.filter((record) => record.status !== 'repaid');
    if (tab === 'completed') rows = rows.filter((record) => record.status === 'repaid');
    if (tab === 'all') {
      // Active loans first, then closed ones; keeps the next action visible.
      rows = [
        ...rows.filter((record) => record.status !== 'repaid'),
        ...rows.filter((record) => record.status === 'repaid'),
      ];
    }
    if (q) rows = rows.filter((record) => record.person_name.toLowerCase().includes(q));
    return rows;
  }, [records, tab, search]);

  const isLoading = recordsLoading && records.length === 0;
  const hasError = recordsError && records.length === 0;

  const retry = () => {
    void refetchRecords();
    void refetchRepayments();
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader
        title="Lent & Received"
        subtitle="Money you lend stays separate from expenses"
        fallbackRoute="/(tabs)"
        right={
          <Pressable
            onPress={() => router.push('/lending/form')}
            accessibilityRole="button"
            accessibilityLabel="Add lending record"
            style={({ pressed }) => [styles.addButton, { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 }]}
          >
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <AppText variant="smallMedium" color="#FFFFFF">
              Add
            </AppText>
          </Pressable>
        }
      />

      {isLoading ? (
        <LoadingView message="Loading lending records…" />
      ) : hasError ? (
        <ErrorView
          title="Could not load lending records"
          message={recordsErrorObject instanceof Error ? recordsErrorObject.message : 'Check your connection and try again.'}
          onRetry={retry}
        />
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ marginBottom: 12 }}>
            <SegmentedControl<'all' | 'lent' | 'borrowed'>
              options={[
                { label: 'All', value: 'all' },
                { label: 'Lent', value: 'lent' },
                { label: 'Borrowed', value: 'borrowed' },
              ]}
              value={directionFilter}
              onChange={setDirectionFilter}
            />
          </View>

          {/* Per-currency summaries. Currencies are never added together. */}
          {summaries.map((summary) => (
            <Card key={summary.currency} style={{ marginBottom: 12 }}>
              <View style={styles.summaryHeader}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="micro" color={colors.primary}>
                    {summary.currency} · LENDING SUMMARY
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 3 }}>
                    {summary.pendingCount + summary.partialCount} active · {summary.completedCount} completed
                  </AppText>
                </View>
                <View style={[styles.currencyChip, { backgroundColor: colors.primarySoft }]}>
                  <AppText variant="caption" color={colors.primaryDark} style={{ fontFamily: 'Manrope_700Bold' }}>
                    {summary.currency}
                  </AppText>
                </View>
              </View>

              <View style={styles.outstandingBlock}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Outstanding balance
                </AppText>
                <AppText
                  variant="h1"
                  color={summary.outstanding > 0 ? colors.text : colors.success}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.65}
                  style={{ marginTop: 2 }}
                >
                  {formatCurrency(summary.outstanding, summary.currency)}
                </AppText>
              </View>

              <View style={[styles.progressTrack, { backgroundColor: colors.track, marginTop: 12 }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.min(100, Math.max(0, summary.progress))}%`,
                      backgroundColor: summary.progress >= 100 ? colors.success : colors.primary,
                    },
                  ]}
                />
              </View>
              <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 6 }}>
                {formatPercent(summary.progress, 0)} of lent money received back
              </AppText>

              <View style={styles.metricsGrid}>
                <View style={[styles.metricTile, { backgroundColor: colors.surfaceMuted }]}>
                  <AppText variant="caption" color={colors.textSecondary}>Total lent</AppText>
                  <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                    {formatCurrency(summary.totalLent, summary.currency)}
                  </AppText>
                </View>
                <View style={[styles.metricTile, { backgroundColor: colors.surfaceMuted }]}>
                  <AppText variant="caption" color={colors.textSecondary}>Money received</AppText>
                  <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                    {formatCurrency(summary.totalReceived, summary.currency)}
                  </AppText>
                </View>
                <View style={[styles.metricTile, { backgroundColor: colors.primarySoft }]}>
                  <AppText variant="caption" color={colors.primaryDark}>Outstanding</AppText>
                  <AppText variant="title" color={colors.primaryDark} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                    {formatCurrency(summary.outstanding, summary.currency)}
                  </AppText>
                </View>
                <View style={[styles.metricTile, { backgroundColor: colors.surfaceMuted }]}>
                  <AppText variant="caption" color={colors.textSecondary}>Fully repaid</AppText>
                  <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                    {formatCurrency(summary.totalRepaidCompleted, summary.currency)}
                  </AppText>
                </View>
              </View>
              <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 9, lineHeight: 17 }}>
                Money received counts every repayment. Fully repaid counts closed loans only.
              </AppText>
            </Card>
          ))}

          {repaymentsError ? (
            <View style={[styles.warning, { backgroundColor: colors.warningSoft }]}>
              <Ionicons name="alert-circle-outline" size={16} color="#B45309" />
              <AppText variant="caption" color="#B45309" style={{ flex: 1 }}>
                Repayment history could not be refreshed. Outstanding amounts may be out of date.
              </AppText>
              <Pressable onPress={() => void refetchRepayments()} hitSlop={8} accessibilityRole="button">
                <AppText variant="caption" color="#B45309" style={{ fontFamily: 'Manrope_700Bold' }}>
                  Retry
                </AppText>
              </Pressable>
            </View>
          ) : null}

          {records.length === 0 ? (
            <Card style={{ marginTop: 4 }}>
              <EmptyState
                icon="hand-left-outline"
                title="No lending records yet"
                message="Track money you lend to friends or family. Record partial or full repayments and always know what is still owed."
                actionLabel="Add lending record"
                onAction={() => router.push('/lending/form')}
              />
            </Card>
          ) : (
            <>
              <AppText variant="h3" style={{ marginTop: 10, marginBottom: 10 }}>
                Your records
              </AppText>

              {records.length > 3 ? (
                <Input
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search by person's name"
                  leftIcon="search-outline"
                  autoCapitalize="words"
                  autoCorrect={false}
                  containerStyle={{ gap: 0, marginBottom: 10 }}
                  rightAccessory={
                    search.length > 0 ? (
                      <Pressable onPress={() => setSearch('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
                        <Ionicons name="close-circle" size={19} color={colors.textMuted} />
                      </Pressable>
                    ) : null
                  }
                />
              ) : null}

              <View style={{ marginBottom: 12 }}>
                <SegmentedControl<LendingTab>
                  options={[
                    { label: 'All', value: 'all' },
                    { label: 'Pending', value: 'pending' },
                    { label: 'Completed', value: 'completed' },
                  ]}
                  value={tab}
                  onChange={setTab}
                />
              </View>

              {filtered.length === 0 ? (
                <Card>
                  <EmptyState
                    compact
                    icon={tab === 'completed' ? 'checkmark-done-outline' : tab === 'pending' ? 'checkmark-circle-outline' : 'search-outline'}
                    title={
                      search.trim()
                        ? 'No matching records'
                        : tab === 'pending'
                          ? 'Nothing pending'
                          : tab === 'completed'
                            ? 'No completed loans yet'
                            : 'No records here'
                    }
                    message={
                      search.trim()
                        ? `No lending record matches “${search.trim()}”. Try another name or clear the search.`
                        : tab === 'completed'
                          ? 'When a loan is fully repaid, it will move here.'
                          : tab === 'pending'
                            ? 'All your lending records are fully repaid. Add a new record to start tracking again.'
                            : 'Add a lending record to see it here.'
                    }
                    actionLabel={tab === 'all' && !search.trim() ? 'Add lending record' : 'Show all records'}
                    onAction={() => {
                      if (tab === 'all' && !search.trim()) router.push('/lending/form');
                      else {
                        setTab('all');
                        setSearch('');
                      }
                    }}
                  />
                </Card>
              ) : (
                filtered.map((record) => (
                  <LendingCard
                    key={record.id}
                    record={record}
                    repayments={repaymentsForRecord(repayments, record.id)}
                    today={today}
                    onPress={() => router.push(`/lending/${record.id}` as never)}
                  />
                ))
              )}

              <AppText variant="caption" color={colors.textMuted} center style={{ marginTop: 6 }}>
                Tap a record to view details, edit it or record a repayment.
              </AppText>
            </>
          )}
        </ScrollView>
      )}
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
    addButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 42,
      paddingHorizontal: 13,
      borderRadius: 14,
    },
    summaryHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    currencyChip: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 10,
    },
    outstandingBlock: {
      marginTop: 12,
    },
    progressTrack: {
      height: 8,
      borderRadius: 4,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 4,
    },
    metricsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: 8,
      marginTop: 12,
    },
    metricTile: {
      width: '48.5%',
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      minHeight: 62,
    },
    warning: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 12,
      borderRadius: 14,
      marginBottom: 10,
    },
    recordTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    recordAmounts: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: 10,
      marginTop: 12,
      marginBottom: 8,
    },
    recordMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginTop: 7,
    },
    directionBadge: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 8,
    },
  });
}
