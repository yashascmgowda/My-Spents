import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { format } from 'date-fns';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeProvider';
import { useExpenses } from '@/hooks/useExpenses';
import { useCategories } from '@/hooks/useCategories';
import { useLendingRecords, useRepayments } from '@/hooks/useLending';
import {
  buildDailyTrend,
  buildMonthlyTrend,
  filterExpenses,
  getCategoryBreakdown,
  getDashboardSummary,
  getPeriodComparison,
  groupTotalsByCurrency,
  limitCategorySlices,
  sortExpensesNewest,
} from '@/lib/analytics';
import {
  addDaysISO,
  currentMonthKey,
  formatDateDisplay,
  formatMonthLabel,
  formatMonthLong,
  monthBounds,
  todayISO,
} from '@/lib/dates';
import {
  firstNameFromName,
  formatCurrency,
  formatCurrencyTotals,
  formatNumber,
} from '@/lib/format';
import { summarizeLending, summarizeLendingByCurrency } from '@/lib/lending';
import type { ThemeColors } from '@/theme/themes';
import { AppText } from '@/components/ui/AppText';
import { Avatar, Divider, SectionHeader } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconBadge } from '@/components/ui/IconBadge';
import { ErrorView, LoadingView, Screen } from '@/components/ui/Screen';
import { TrendPill } from '@/components/ui/TrendPill';
import { DailyBarChart } from '@/components/charts/DailyBarChart';
import { DonutChart } from '@/components/charts/DonutChart';
import { MonthComparisonBars } from '@/components/charts/MonthComparisonBars';
import { MonthlyBarChart } from '@/components/charts/MonthlyBarChart';
import { TransactionRow } from '@/components/TransactionRow';
import { UpdateBanner } from '@/components/UpdateBanner';

function greetingForNow(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function differenceLine(
  direction: 'up' | 'down' | 'flat' | 'new',
  difference: number,
  currency: string,
  previousLabel: string,
  currentTotal: number,
): string {
  if (direction === 'new') {
    return `+${formatCurrency(difference, currency)} vs ${previousLabel} · no spending last month`;
  }
  if (direction === 'flat') {
    return currentTotal === 0
      ? `No spending recorded in ${previousLabel} either.`
      : `Exactly the same as ${previousLabel}.`;
  }
  if (direction === 'up') {
    return `+${formatCurrency(Math.abs(difference), currency)} more than ${previousLabel}`;
  }
  return `${formatCurrency(Math.abs(difference), currency)} less than ${previousLabel}`;
}

export default function HomeScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const { profile } = useAuth();

  const {
    data: expenses = [],
    isLoading: expensesLoading,
    isError: expensesError,
    error: expensesErrorObject,
    refetch: refetchExpenses,
  } = useExpenses();
  const {
    data: categories = [],
  } = useCategories();
  const {
    data: lending = [],
    isError: lendingError,
    refetch: refetchLending,
  } = useLendingRecords();
  const {
    data: repayments = [],
    isError: repaymentsError,
    refetch: refetchRepayments,
  } = useRepayments();

  const [refreshing, setRefreshing] = useState(false);
  const [friendsView, setFriendsView] = useState<'lent' | 'borrowed'>('lent');

  const nowISO = todayISO();
  const monthKey = currentMonthKey(nowISO);
  const defaultCurrency = profile?.default_currency ?? 'INR';
  const greeting = greetingForNow();
  const firstName = firstNameFromName(profile?.full_name, 'there');
  const todayLabel = useMemo(() => format(new Date(), 'EEEE, d MMMM yyyy'), []);

  const summary = useMemo(
    () => getDashboardSummary(expenses, defaultCurrency, nowISO),
    [expenses, defaultCurrency, nowISO],
  );
  const comparison = useMemo(
    () => getPeriodComparison(expenses, monthKey, defaultCurrency),
    [expenses, monthKey, defaultCurrency],
  );
  const monthlyPoints = useMemo(
    () => buildMonthlyTrend(expenses, monthKey, 6, defaultCurrency),
    [expenses, monthKey, defaultCurrency],
  );
  const monthSlices = useMemo(
    () => getCategoryBreakdown(expenses, defaultCurrency, monthBounds(monthKey), categories),
    [expenses, defaultCurrency, monthKey, categories],
  );
  const donutSlices = useMemo(() => limitCategorySlices(monthSlices, 4), [monthSlices]);
  const dailyPoints = useMemo(
    () => buildDailyTrend(expenses, addDaysISO(nowISO, -13), nowISO, defaultCurrency),
    [expenses, nowISO, defaultCurrency],
  );
  const hasDailySpending = useMemo(() => dailyPoints.some((point) => point.total > 0), [dailyPoints]);
  const recent = useMemo(() => sortExpensesNewest(expenses).slice(0, 5), [expenses]);
  const otherCurrencyTotals = useMemo(() => {
    const bounds = monthBounds(monthKey);
    return groupTotalsByCurrency(filterExpenses(expenses, { ...bounds }), defaultCurrency).filter(
      (item) => item.currency !== defaultCurrency,
    );
  }, [expenses, defaultCurrency, monthKey]);

  const lentRecords = useMemo(() => lending.filter((record) => (record.direction || 'lent') === 'lent'), [lending]);
  const borrowedRecords = useMemo(() => lending.filter((record) => (record.direction || 'lent') === 'borrowed'), [lending]);
  const lendingSummary = useMemo(
    () => summarizeLending(lentRecords, repayments, defaultCurrency),
    [lentRecords, repayments, defaultCurrency],
  );
  const borrowedSummary = useMemo(
    () => summarizeLending(borrowedRecords, repayments, defaultCurrency),
    [borrowedRecords, repayments, defaultCurrency],
  );
  const hasBorrowed = borrowedSummary.totalCount > 0;
  const otherLendingSummaries = useMemo(
    () =>
      summarizeLendingByCurrency(lending, repayments, [defaultCurrency]).filter(
        (item) => item.currency !== defaultCurrency && item.totalCount > 0,
      ),
    [lending, repayments, defaultCurrency],
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([refetchExpenses(), refetchLending(), refetchRepayments()]);
    } finally {
      setRefreshing(false);
    }
  }, [refetchExpenses, refetchLending, refetchRepayments]);

  const openExpenseForm = (id?: string) => {
    if (id) router.push(`/expense-form?id=${id}` as never);
    else router.push('/expense-form');
  };

  const openCategoryInAnalytics = (category: string) => {
    if (category === 'Other categories') router.push('/(tabs)/analytics');
    else router.push(`/(tabs)/analytics?category=${encodeURIComponent(category)}` as never);
  };

  const summaryCards: {
    label: string;
    value: string;
    caption: string;
    icon: string;
    color: string;
  }[] = [
    {
      label: "Today's expenses",
      value: formatCurrency(summary.todayTotal, defaultCurrency),
      caption: formatDateDisplay(nowISO),
      icon: 'today-outline',
      color: '#2563EB',
    },
    {
      label: 'Transactions this month',
      value: formatNumber(summary.transactionCount),
      caption: formatMonthLabel(monthKey, 'long'),
      icon: 'receipt-outline',
      color: '#0D9488',
    },
    {
      label: 'Average daily spend',
      value: formatCurrency(summary.averageDaily, defaultCurrency),
      caption: `Across ${summary.daysElapsed} ${summary.daysElapsed === 1 ? 'day' : 'days'}`,
      icon: 'speedometer-outline',
      color: '#F97316',
    },
    {
      label: 'Previous month',
      value: formatCurrency(summary.previousMonthTotal, defaultCurrency),
      caption: formatMonthLong(summary.previousMonthKey),
      icon: 'calendar-outline',
      color: '#DB2777',
    },
  ];

  const quickActions: {
    label: string;
    icon: string;
    color: string;
    onPress: () => void;
    accessibilityLabel: string;
  }[] = [
    {
      label: 'Add expense',
      icon: 'add-outline',
      color: colors.primary,
      onPress: () => openExpenseForm(),
      accessibilityLabel: 'Add expense',
    },
    {
      label: 'Transactions',
      icon: 'receipt-outline',
      color: '#2563EB',
      onPress: () => router.push('/(tabs)/transactions'),
      accessibilityLabel: 'View transactions',
    },
    {
      label: 'Analytics',
      icon: 'stats-chart-outline',
      color: '#0D9488',
      onPress: () => router.push('/(tabs)/analytics'),
      accessibilityLabel: 'View analytics',
    },
    {
      label: 'Lent & received',
      icon: 'people-outline',
      color: '#F97316',
      onPress: () => router.push('/lending'),
      accessibilityLabel: 'Track money lent and received',
    },
  ];

  const showInitialLoading = expensesLoading && expenses.length === 0;

  return (
    <Screen edges={['top']}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <AppText variant="micro" color={colors.primary}>
              MY SPENTS
            </AppText>
            <AppText variant="h2" numberOfLines={1} style={{ marginTop: 3 }}>
              {greeting}, {firstName}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }}>
              {todayLabel}
            </AppText>
          </View>
          <Pressable
            onPress={() => router.push('/(tabs)/settings')}
            accessibilityRole="button"
            accessibilityLabel="Open profile and settings"
            hitSlop={6}
          >
            <Avatar name={profile?.full_name} size={44} />
          </Pressable>
        </View>

        <UpdateBanner />

        {showInitialLoading ? (
          <LoadingView message="Loading your money…" compact />
        ) : expensesError && expenses.length === 0 ? (
          <ErrorView
            title="Could not load your dashboard"
            message={expensesErrorObject instanceof Error ? expensesErrorObject.message : 'Check your connection and try again.'}
            onRetry={() => void refetchExpenses()}
            compact
          />
        ) : (
          <>
            {/* Hero: this month + comparison */}
            <LinearGradient
              colors={[colors.primary, colors.secondary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.hero, { shadowColor: colors.primary }]}
            >
              <View pointerEvents="none" style={styles.heroCircleOne} />
              <View pointerEvents="none" style={styles.heroCircleTwo} />
              <View style={styles.heroTop}>
                <AppText variant="micro" color="rgba(255,255,255,0.78)" style={{ flex: 1 }}>
                  SPENT IN {formatMonthLong(monthKey).toUpperCase()}
                </AppText>
                <View style={styles.heroIcon}>
                  <Ionicons name="wallet-outline" size={20} color="#FFFFFF" />
                </View>
              </View>

              <AppText
                color="#FFFFFF"
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
                style={styles.heroAmount}
              >
                {formatCurrency(summary.totalThisMonth, defaultCurrency)}
              </AppText>

              <View style={styles.heroTrendRow}>
                <TrendPill direction={summary.direction} percentChange={summary.percentChange} size="md" />
                <AppText variant="caption" color="rgba(255,255,255,0.82)" style={{ flex: 1 }} numberOfLines={1}>
                  vs {formatMonthLong(summary.previousMonthKey)} ({formatCurrency(summary.previousMonthTotal, defaultCurrency)})
                </AppText>
              </View>

              <AppText variant="small" color="rgba(255,255,255,0.88)" style={{ marginTop: 8, lineHeight: 19 }}>
                {differenceLine(
                  summary.direction,
                  summary.difference,
                  defaultCurrency,
                  formatMonthLong(summary.previousMonthKey),
                  summary.totalThisMonth,
                )}
              </AppText>

              <View style={styles.heroDivider} />

              <View style={styles.heroStats}>
                <View style={{ flex: 1 }}>
                  <AppText variant="micro" color="rgba(255,255,255,0.68)">
                    AVG / DAY
                  </AppText>
                  <AppText variant="title" color="#FFFFFF" numberOfLines={1} style={{ marginTop: 3 }}>
                    {formatCurrency(summary.averageDaily, defaultCurrency)}
                  </AppText>
                </View>
                <View style={styles.heroStatDivider} />
                <View style={{ flex: 1, paddingLeft: 14 }}>
                  <AppText variant="micro" color="rgba(255,255,255,0.68)">
                    TRANSACTIONS
                  </AppText>
                  <AppText variant="title" color="#FFFFFF" numberOfLines={1} style={{ marginTop: 3 }}>
                    {formatNumber(summary.transactionCount)} this month
                  </AppText>
                </View>
              </View>
            </LinearGradient>

            {/* Summary cards */}
            <View style={styles.statsGrid}>
              {summaryCards.map((card) => (
                <Card key={card.label} padding={14} style={styles.statCard}>
                  <View style={styles.statTop}>
                    <IconBadge icon={card.icon} color={card.color} size={34} iconSize={17} />
                    <AppText variant="caption" color={colors.textMuted} numberOfLines={1} style={{ flex: 1, textAlign: 'right', marginLeft: 6 }}>
                      {card.caption}
                    </AppText>
                  </View>
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ marginTop: 10 }}>
                    {card.label}
                  </AppText>
                  <AppText
                    variant="h3"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.68}
                    style={{ marginTop: 2 }}
                  >
                    {card.value}
                  </AppText>
                </Card>
              ))}
            </View>

            {otherCurrencyTotals.length > 0 ? (
              <Card variant="muted" padding={14} style={{ marginTop: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="globe-outline" size={17} color={colors.primary} />
                  <AppText variant="label" style={{ flex: 1 }}>
                    Other currencies this month
                  </AppText>
                </View>
                <View style={{ marginTop: 8, gap: 6 }}>
                  {otherCurrencyTotals.map((item) => (
                    <View key={item.currency} style={styles.otherCurrencyRow}>
                      <AppText variant="smallMedium" color={colors.textSecondary}>
                        {item.currency} · {item.count} {item.count === 1 ? 'transaction' : 'transactions'}
                      </AppText>
                      <AppText variant="smallMedium">{formatCurrency(item.total, item.currency)}</AppText>
                    </View>
                  ))}
                </View>
                <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 8 }}>
                  Shown separately from {defaultCurrency}. No exchange rate is applied.
                </AppText>
              </Card>
            ) : null}

            {/* Quick actions */}
            <SectionHeader title="Quick actions" style={{ marginTop: 22, marginBottom: 10 }} />
            <Card padding={8}>
              <View style={styles.quickRow}>
                {quickActions.map((action) => (
                  <Pressable
                    key={action.label}
                    onPress={action.onPress}
                    accessibilityRole="button"
                    accessibilityLabel={action.accessibilityLabel}
                    style={({ pressed }) => [styles.quickItem, { opacity: pressed ? 0.65 : 1 }]}
                  >
                    <IconBadge icon={action.icon} color={action.color} size={46} iconSize={22} />
                    <AppText variant="caption" color={colors.text} center numberOfLines={2} style={styles.quickLabel}>
                      {action.label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </Card>

            {/* Monthly spending overview */}
            <Card style={{ marginTop: 16 }}>
              <SectionHeader
                title="Monthly overview"
                actionLabel="Analytics"
                onAction={() => router.push('/(tabs)/analytics')}
              />
              <MonthlyBarChart points={monthlyPoints} currency={defaultCurrency} />
            </Card>

            {/* Current vs previous month comparison */}
            <Card style={{ marginTop: 14 }}>
              <View style={styles.cardTitleRow}>
                <AppText variant="h3" style={{ flex: 1 }}>
                  Spending comparison
                </AppText>
                <TrendPill direction={comparison.direction} percentChange={comparison.percentChange} />
              </View>
              <MonthComparisonBars comparison={comparison} showTitle={false} />
            </Card>

            {/* Category breakdown */}
            <Card style={{ marginTop: 14 }}>
              <SectionHeader
                title="Where your money went"
                actionLabel="Details"
                onAction={() => router.push('/(tabs)/analytics')}
              />
              <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: -6, marginBottom: 14 }}>
                {formatMonthLong(monthKey)} · {defaultCurrency}
              </AppText>
              {monthSlices.length > 0 ? (
                <DonutChart
                  slices={donutSlices}
                  currency={defaultCurrency}
                  centerCaption="This month"
                  onSelectCategory={openCategoryInAnalytics}
                />
              ) : (
                <EmptyState
                  compact
                  icon="pie-chart-outline"
                  title="No spending this month"
                  message={`Add an expense in ${defaultCurrency} to see your category breakdown.`}
                  actionLabel="Add expense"
                  onAction={() => openExpenseForm()}
                />
              )}
            </Card>

            {/* Daily spending */}
            <Card style={{ marginTop: 14 }}>
              <SectionHeader
                title="Daily spending"
                actionLabel="Analytics"
                onAction={() => router.push('/(tabs)/analytics')}
              />
              <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: -6, marginBottom: 12 }}>
                Last 14 days · {defaultCurrency}
              </AppText>
              {hasDailySpending ? (
                <DailyBarChart points={dailyPoints} currency={defaultCurrency} plotHeight={92} />
              ) : (
                <EmptyState
                  compact
                  icon="calendar-outline"
                  title="No recent spending"
                  message="Your daily trend will appear here when you record an expense."
                />
              )}
            </Card>

            {/* Recent transactions */}
            <Card style={{ marginTop: 14 }}>
              <SectionHeader
                title="Recent transactions"
                actionLabel="View all"
                onAction={() => router.push('/(tabs)/transactions')}
              />
              {recent.length === 0 ? (
                <EmptyState
                  compact
                  icon="receipt-outline"
                  title="No transactions yet"
                  message="Add your first expense. It will show here straight away."
                  actionLabel="Add expense"
                  onAction={() => openExpenseForm()}
                />
              ) : (
                recent.map((expense, index) => (
                  <View key={expense.id}>
                    <TransactionRow
                      expense={expense}
                      categories={categories}
                      onPress={() => openExpenseForm(expense.id)}
                    />
                    {index < recent.length - 1 ? <Divider /> : null}
                  </View>
                ))
              )}
            </Card>

            {/* Friends money (lent or received) */}
            <Card style={{ marginTop: 14 }}>
              <SectionHeader
                title="Friends money"
                actionLabel="Open"
                onAction={() => router.push(friendsView === 'borrowed' ? '/lending?direction=borrowed' : '/lending')}
              />
              <View style={{ marginBottom: 10 }}>
                <SegmentedControl<'lent' | 'borrowed'>
                  options={[
                    { label: 'Lent', value: 'lent' },
                    { label: 'Received', value: 'borrowed' },
                  ]}
                  value={friendsView}
                  onChange={setFriendsView}
                />
              </View>
              {lendingError || repaymentsError ? (
                <ErrorView
                  compact
                  title="Lending summary unavailable"
                  message="Could not load your lending records. Pull down to refresh or try again."
                  onRetry={() => void refetchLending()}
                />
              ) : friendsView === 'lent' ? (
                <>
                  <View style={styles.lendingGrid}>
                    <View style={[styles.lendingTile, { backgroundColor: colors.surfaceMuted }]}>
                      <AppText variant="caption" color={colors.textSecondary}>Total lent</AppText>
                      <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                        {formatCurrency(lendingSummary.totalLent, defaultCurrency)}
                      </AppText>
                    </View>
                    <View style={[styles.lendingTile, { backgroundColor: colors.surfaceMuted }]}>
                      <AppText variant="caption" color={colors.textSecondary}>Money received</AppText>
                      <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                        {formatCurrency(lendingSummary.totalReceived, defaultCurrency)}
                      </AppText>
                    </View>
                    <View style={[styles.lendingTile, { backgroundColor: colors.primarySoft }]}>
                      <AppText variant="caption" color={colors.primaryDark}>Outstanding</AppText>
                      <AppText variant="title" color={colors.primaryDark} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                        {formatCurrency(lendingSummary.outstanding, defaultCurrency)}
                      </AppText>
                    </View>
                    <View style={[styles.lendingTile, { backgroundColor: colors.surfaceMuted }]}>
                      <AppText variant="caption" color={colors.textSecondary}>Fully repaid</AppText>
                      <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                        {formatCurrency(lendingSummary.totalRepaidCompleted, defaultCurrency)}
                      </AppText>
                    </View>
                  </View>
                  {otherLendingSummaries.length > 0 ? (
                    <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 10 }}>
                      Other currencies: {formatCurrencyTotals(otherLendingSummaries.map((s) => ({ currency: s.currency, total: s.outstanding }))) || 'none'} outstanding.
                    </AppText>
                  ) : null}
                  <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 8, lineHeight: 17 }}>
                    Kept separate from expenses. Money received counts all repayments; fully repaid counts closed loans.
                  </AppText>
                  {lentRecords.length === 0 ? (
                    <Button
                      label="Add lending record"
                      onPress={() => router.push('/lending/form')}
                      variant="secondary"
                      size="sm"
                      icon="add"
                      style={{ marginTop: 12 }}
                    />
                  ) : null}
                </>
              ) : (
                <>
                  <View style={styles.lendingGrid}>
                    <View style={[styles.lendingTile, { backgroundColor: colors.surfaceMuted }]}>
                      <AppText variant="caption" color={colors.textSecondary}>Total received</AppText>
                      <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                        {formatCurrency(borrowedSummary.totalLent, defaultCurrency)}
                      </AppText>
                    </View>
                    <View style={[styles.lendingTile, { backgroundColor: colors.surfaceMuted }]}>
                      <AppText variant="caption" color={colors.textSecondary}>Paid back</AppText>
                      <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                        {formatCurrency(borrowedSummary.totalReceived, defaultCurrency)}
                      </AppText>
                    </View>
                    <View style={[styles.lendingTile, { backgroundColor: colors.warningSoft }]}>
                      <AppText variant="caption" color="#B45309">Still owed</AppText>
                      <AppText variant="title" color="#B45309" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                        {formatCurrency(borrowedSummary.outstanding, defaultCurrency)}
                      </AppText>
                    </View>
                    <View style={[styles.lendingTile, { backgroundColor: colors.surfaceMuted }]}>
                      <AppText variant="caption" color={colors.textSecondary}>Fully paid</AppText>
                      <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2 }}>
                        {formatCurrency(borrowedSummary.totalRepaidCompleted, defaultCurrency)}
                      </AppText>
                    </View>
                  </View>
                  <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 8, lineHeight: 17 }}>
                    Kept separate from expenses and from money you lent. Repayments are money you paid back.
                  </AppText>
                  {borrowedRecords.length === 0 ? (
                    <Button
                      label="Add borrowed record"
                      onPress={() => router.push('/lending/form?direction=borrowed' as never)}
                      variant="secondary"
                      size="sm"
                      icon="add"
                      style={{ marginTop: 12 }}
                    />
                  ) : null}
                </>
              )}
            </Card>

            <AppText variant="caption" color={colors.textMuted} center style={{ marginTop: 20 }}>
              My Spents · Track. Understand. Save.
            </AppText>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: {
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 130,
      width: '100%',
      maxWidth: 680,
      alignSelf: 'center',
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginBottom: 16,
    },
    hero: {
      borderRadius: 26,
      padding: 20,
      overflow: 'hidden',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.24,
      shadowRadius: 20,
      elevation: 5,
    },
    heroCircleOne: {
      position: 'absolute',
      width: 190,
      height: 190,
      borderRadius: 95,
      backgroundColor: 'rgba(255,255,255,0.08)',
      top: -80,
      right: -60,
    },
    heroCircleTwo: {
      position: 'absolute',
      width: 130,
      height: 130,
      borderRadius: 65,
      backgroundColor: 'rgba(255,255,255,0.06)',
      bottom: -60,
      left: -40,
    },
    heroTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    heroIcon: {
      width: 38,
      height: 38,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.16)',
    },
    heroAmount: {
      fontFamily: 'Manrope_800ExtraBold',
      fontSize: 36,
      lineHeight: 44,
      letterSpacing: -0.8,
      marginTop: 8,
      color: '#FFFFFF',
    },
    heroTrendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 8,
    },
    heroDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: 'rgba(255,255,255,0.2)',
      marginVertical: 14,
    },
    heroStats: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    heroStatDivider: {
      width: StyleSheet.hairlineWidth,
      height: 34,
      backgroundColor: 'rgba(255,255,255,0.22)',
    },
    statsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: 12,
      marginTop: 14,
    },
    statCard: {
      width: '48.2%',
      borderRadius: 19,
      minHeight: 116,
      justifyContent: 'space-between',
    },
    statTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    otherCurrencyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    quickRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    quickItem: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 8,
      paddingHorizontal: 2,
      minHeight: 86,
    },
    quickLabel: {
      marginTop: 7,
      lineHeight: 16,
    },
    cardTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 12,
    },
    lendingGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: 8,
    },
    lendingTile: {
      width: '48.5%',
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      minHeight: 62,
    },
  });
}
