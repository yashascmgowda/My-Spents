import React, { useEffect, useMemo, useState } from 'react';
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
import { useExpenses } from '@/hooks/useExpenses';
import { useCategories } from '@/hooks/useCategories';
import {
  buildDailyTrend,
  buildInsights,
  buildMonthlyTrend,
  filterExpenses,
  getAvailableCurrencies,
  getAverageDaily,
  getCategoryBreakdown,
  getHighestDay,
  getPeriodComparison,
  sumExpenses,
  transactionsForCategory,
  trailingWindow,
  type InsightTone,
} from '@/lib/analytics';
import { CURRENCY_PICKER_OPTIONS, getCurrency } from '@/lib/currencies';
import {
  formatDateLong,
  formatMonthLong,
  getPresetRange,
  monthKeyFromISO,
  RANGE_PRESET_OPTIONS,
  todayISO,
  type RangePreset,
} from '@/lib/dates';
import {
  formatCurrency,
  formatPercent,
} from '@/lib/format';
import type { ThemeColors } from '@/theme/themes';
import { AppText } from '@/components/ui/AppText';
import { CalendarModal } from '@/components/ui/CalendarModal';
import { Card } from '@/components/ui/Card';
import { DateField } from '@/components/ui/DateField';
import { EmptyState } from '@/components/ui/EmptyState';
import { Divider, SectionHeader } from '@/components/ui/BrandMark';
import { CategoryIcon, IconBadge } from '@/components/ui/IconBadge';
import { ErrorView, LoadingView, Screen, ScreenHeader } from '@/components/ui/Screen';
import { SelectSheet } from '@/components/ui/SelectSheet';
import { TrendPill } from '@/components/ui/TrendPill';
import { DailyBarChart } from '@/components/charts/DailyBarChart';
import { DonutChart } from '@/components/charts/DonutChart';
import { MonthComparisonBars } from '@/components/charts/MonthComparisonBars';
import { MonthlyBarChart } from '@/components/charts/MonthlyBarChart';
import { TransactionRow } from '@/components/TransactionRow';

type PeriodChip = RangePreset;

const PERIOD_CHIPS: { value: PeriodChip; label: string }[] = [
  ...RANGE_PRESET_OPTIONS,
  { value: 'custom', label: 'Custom' },
];

const TONE_COLORS: Record<InsightTone, string> = {
  purple: '#16A34A',
  green: '#059669',
  orange: '#EA580C',
  blue: '#2563EB',
  rose: '#DB2777',
  slate: '#64748B',
};

export default function AnalyticsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const { profile } = useAuth();
  const defaultCurrency = profile?.default_currency ?? 'INR';
  const params = useLocalSearchParams<{ category?: string }>();
  const paramCategory = Array.isArray(params.category) ? params.category[0] : params.category;

  const {
    data: expenses = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useExpenses();
  const { data: categories = [] } = useCategories();

  const nowISO = todayISO();
  const [preset, setPreset] = useState<PeriodChip>('this_month');
  const [customFrom, setCustomFrom] = useState<string | null>(null);
  const [customTo, setCustomTo] = useState<string | null>(null);
  const [currencyCode, setCurrencyCode] = useState(defaultCurrency);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(paramCategory ?? null);
  const [calendarTarget, setCalendarTarget] = useState<'from' | 'to' | null>(null);
  const [currencySheetOpen, setCurrencySheetOpen] = useState(false);

  useEffect(() => {
    if (paramCategory) setSelectedCategory(paramCategory);
  }, [paramCategory]);

  const availableCurrencies = useMemo(
    () => getAvailableCurrencies(expenses, defaultCurrency),
    [expenses, defaultCurrency],
  );

  const activeCurrency = availableCurrencies.some((currency) => currency.code === currencyCode)
    ? currencyCode
    : defaultCurrency;

  useEffect(() => {
    if (currencyCode !== activeCurrency) setCurrencyCode(activeCurrency);
  }, [currencyCode, activeCurrency]);

  const range = useMemo(() => {
    if (preset === 'custom') {
      let from = customFrom ?? `${nowISO.slice(0, 7)}-01`;
      let to = customTo ?? nowISO;
      if (from > to) {
        const temp = from;
        from = to;
        to = temp;
      }
      return { from, to };
    }
    return getPresetRange(preset, nowISO, expenses);
  }, [preset, customFrom, customTo, nowISO, expenses]);

  const rangeExpenses = useMemo(
    () => filterExpenses(expenses, { from: range.from, to: range.to, currency: activeCurrency }),
    [expenses, range.from, range.to, activeCurrency],
  );
  const rangeTotal = useMemo(() => sumExpenses(rangeExpenses), [rangeExpenses]);
  const average = useMemo(
    () => getAverageDaily(rangeExpenses, range.from, range.to, nowISO),
    [rangeExpenses, range.from, range.to, nowISO],
  );

  const slices = useMemo(
    () => getCategoryBreakdown(expenses, activeCurrency, range, categories),
    [expenses, activeCurrency, range, categories],
  );

  const comparisonMonth = monthKeyFromISO(range.to);
  const comparison = useMemo(
    () => getPeriodComparison(expenses, comparisonMonth, activeCurrency),
    [expenses, comparisonMonth, activeCurrency],
  );

  const monthlyPoints = useMemo(
    () => buildMonthlyTrend(expenses, comparisonMonth, 12, activeCurrency),
    [expenses, comparisonMonth, activeCurrency],
  );

  const dailyFrom = useMemo(() => trailingWindow(range.from, range.to, 31), [range.from, range.to]);
  const dailyPoints = useMemo(
    () => buildDailyTrend(expenses, dailyFrom, range.to, activeCurrency),
    [expenses, dailyFrom, range.to, activeCurrency],
  );
  const dailyHasSpending = useMemo(() => dailyPoints.some((point) => point.total > 0), [dailyPoints]);
  const peakDay = useMemo(() => getHighestDay(dailyPoints), [dailyPoints]);
  const showingTrailingWindow = dailyFrom !== range.from;

  const insights = useMemo(
    () => buildInsights(expenses, range, activeCurrency, categories, nowISO),
    [expenses, range, activeCurrency, categories, nowISO],
  );

  const selectedSlice = useMemo(
    () => slices.find((slice) => slice.category === selectedCategory) ?? null,
    [slices, selectedCategory],
  );

  useEffect(() => {
    if (selectedCategory && !slices.some((slice) => slice.category === selectedCategory)) {
      setSelectedCategory(null);
    }
  }, [slices, selectedCategory]);

  const selectedTransactions = useMemo(() => {
    if (!selectedCategory) return [];
    return transactionsForCategory(expenses, selectedCategory, range, activeCurrency);
  }, [expenses, selectedCategory, range, activeCurrency]);

  const currencyOptions = useMemo(
    () =>
      CURRENCY_PICKER_OPTIONS.filter((option) =>
        availableCurrencies.some((currency) => currency.code === option.value),
      ),
    [availableCurrencies],
  );

  const choosePreset = (next: PeriodChip) => {
    setPreset(next);
    if (next === 'custom') {
      if (!customFrom) setCustomFrom(`${nowISO.slice(0, 7)}-01`);
      if (!customTo) setCustomTo(nowISO);
    }
  };

  const clearCategory = () => setSelectedCategory(null);
  const hasAnyExpenses = expenses.length > 0;

  const rangeLabel = `${formatDateLong(range.from)} – ${formatDateLong(range.to)}`;
  const currencyInfo = getCurrency(activeCurrency);

  return (
    <Screen edges={['top']}>
      <ScreenHeader
        title="Analytics"
        subtitle="Patterns from your own spending"
        showBack={false}
        right={
          <Pressable
            onPress={() => setCurrencySheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Currency ${activeCurrency}. Tap to change.`}
            style={({ pressed }) => [styles.currencyButton, { backgroundColor: colors.primarySoft, opacity: pressed ? 0.7 : 1 }]}
          >
            <AppText variant="smallMedium" color={colors.primaryDark}>
              {currencyInfo.symbol} {activeCurrency}
            </AppText>
            <Ionicons name="chevron-down" size={14} color={colors.primary} />
          </Pressable>
        }
      />

      {isLoading && expenses.length === 0 ? (
        <LoadingView message="Loading analytics…" />
      ) : isError && expenses.length === 0 ? (
        <ErrorView
          title="Could not load analytics"
          message={error instanceof Error ? error.message : 'Check your connection and try again.'}
          onRetry={() => void refetch()}
        />
      ) : !hasAnyExpenses ? (
        <ScrollView contentContainerStyle={styles.emptyContent}>
          <Card>
            <EmptyState
              icon="stats-chart-outline"
              title="No analytics yet"
              message="Add your first expense to unlock category charts, monthly trends, daily patterns and real spending insights."
              actionLabel="Add expense"
              onAction={() => router.push('/expense-form')}
            />
          </Card>
        </ScrollView>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Period chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
            style={{ marginHorizontal: -18 }}
          >
            {PERIOD_CHIPS.map((chip) => {
              const active = preset === chip.value;
              return (
                <Pressable
                  key={chip.value}
                  onPress={() => choosePreset(chip.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primary : colors.surface,
                      borderColor: active ? colors.primary : colors.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <AppText variant="smallMedium" color={active ? '#FFFFFF' : colors.text}>
                    {chip.label}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.rangeRow}>
            <Ionicons name="calendar-outline" size={15} color={colors.textSecondary} />
            <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
              {rangeLabel}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {rangeExpenses.length} {rangeExpenses.length === 1 ? 'txn' : 'txns'}
            </AppText>
          </View>

          {preset === 'custom' ? (
            <Card variant="muted" padding={14}>
              <View style={styles.customRangeRow}>
                <View style={{ flex: 1 }}>
                  <DateField
                    label="From"
                    value={customFrom}
                    placeholder="Start date"
                    onPress={() => setCalendarTarget('from')}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <DateField
                    label="To"
                    value={customTo}
                    placeholder="End date"
                    onPress={() => setCalendarTarget('to')}
                  />
                </View>
              </View>
              <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 8 }}>
                Category, daily and insight results use this exact range. Monthly trend shows the 12 months ending at the end date.
              </AppText>
            </Card>
          ) : null}

          <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 10 }}>
            All charts and insights below use {currencyInfo.name} ({activeCurrency}). Other currencies are never mixed in.
          </AppText>

          {/* Period summary */}
          <Card style={{ marginTop: 12 }}>
            <View style={styles.summaryTop}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="micro" color={colors.textMuted}>
                  TOTAL SPENT IN THIS PERIOD
                </AppText>
                <AppText
                  variant="h1"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.62}
                  style={{ marginTop: 4 }}
                >
                  {formatCurrency(rangeTotal, activeCurrency)}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 4 }}>
                  {rangeExpenses.length} {rangeExpenses.length === 1 ? 'transaction' : 'transactions'} · Avg {formatCurrency(average.average, activeCurrency)}/day
                </AppText>
              </View>
              <View style={[styles.currencyBadge, { backgroundColor: colors.primarySoft }]}>
                <AppText variant="label" color={colors.primaryDark}>
                  {activeCurrency}
                </AppText>
              </View>
            </View>
          </Card>

          {/* A. Category breakdown */}
          <Card style={{ marginTop: 14 }}>
            <SectionHeader title="Category breakdown" />
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: -6, marginBottom: 12 }}>
              {rangeLabel} · {activeCurrency}
            </AppText>
            {slices.length > 0 ? (
              <>
                <DonutChart
                  slices={slices}
                  currency={activeCurrency}
                  selectedCategory={selectedCategory}
                  onSelectCategory={(category) =>
                    setSelectedCategory((current) => (current === category ? null : category))
                  }
                  centerCaption={selectedSlice ? 'Selected' : 'Period total'}
                />
                <AppText variant="caption" color={colors.textMuted} center style={{ marginTop: 12 }}>
                  {selectedSlice
                    ? 'Tap the selected category again or use Clear to see all categories.'
                    : 'Tap a slice or a legend row to see that category’s transactions.'}
                </AppText>
              </>
            ) : (
              <EmptyState
                compact
                icon="pie-chart-outline"
                title={`No ${activeCurrency} spending in this range`}
                message={`No expenses in ${activeCurrency} fall inside ${rangeLabel}. Try another currency or date range.`}
              />
            )}
          </Card>

          {/* Selected category transactions */}
          {selectedSlice ? (
            <Card style={{ marginTop: 14, borderColor: colors.primaryBorder, borderWidth: 1 }}>
              <View style={styles.selectedHeader}>
                <CategoryIcon
                  category={selectedSlice.category}
                  icon={selectedSlice.icon}
                  color={selectedSlice.color}
                  categories={categories}
                  size={44}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="title" numberOfLines={1}>
                    {selectedSlice.category}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                    {selectedTransactions.length} {selectedTransactions.length === 1 ? 'transaction' : 'transactions'} · {formatPercent(selectedSlice.percentage)} of period spending
                  </AppText>
                </View>
                <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
                  <AppText variant="amountSmall" numberOfLines={1}>
                    {formatCurrency(selectedSlice.amount, activeCurrency)}
                  </AppText>
                  <Pressable
                    onPress={clearCategory}
                    accessibilityRole="button"
                    accessibilityLabel="Clear selected category"
                    hitSlop={8}
                    style={({ pressed }) => [{ marginTop: 2, opacity: pressed ? 0.6 : 1 }]}
                  >
                    <AppText variant="caption" color={colors.primary} style={{ fontFamily: 'Manrope_700Bold' }}>
                      Clear
                    </AppText>
                  </Pressable>
                </View>
              </View>
              <View style={[styles.selectedDivider, { backgroundColor: colors.border }]} />
              {selectedTransactions.length === 0 ? (
                <AppText variant="small" color={colors.textSecondary} center style={{ paddingVertical: 14 }}>
                  No transactions in this category for the selected period.
                </AppText>
              ) : (
                selectedTransactions.map((expense, index) => (
                  <View key={expense.id}>
                    <TransactionRow
                      expense={expense}
                      categories={categories}
                      showDescription
                      onPress={() => router.push(`/expense-form?id=${expense.id}` as never)}
                    />
                    {index < selectedTransactions.length - 1 ? <Divider /> : null}
                  </View>
                ))
              )}
            </Card>
          ) : null}

          {/* B. Monthly trend */}
          <Card style={{ marginTop: 14 }}>
            <SectionHeader title="Monthly spending trend" />
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: -6, marginBottom: 12 }}>
              Last 12 months ending {formatMonthLong(comparisonMonth)} · {activeCurrency}
            </AppText>
            <MonthlyBarChart points={monthlyPoints} currency={activeCurrency} />
          </Card>

          {/* D. Monthly comparison */}
          <Card style={{ marginTop: 14 }}>
            <View style={styles.cardTitleRow}>
              <AppText variant="h3" style={{ flex: 1 }}>
                Monthly comparison
              </AppText>
              <TrendPill direction={comparison.direction} percentChange={comparison.percentChange} />
            </View>
            <MonthComparisonBars comparison={comparison} showTitle={false} />
          </Card>

          {/* C. Daily spending */}
          <Card style={{ marginTop: 14 }}>
            <SectionHeader title="Daily spending" />
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: -6, marginBottom: 12 }}>
              {showingTrailingWindow
                ? `Last 31 days of the selected range · ${formatDateLong(dailyFrom)} – ${formatDateLong(range.to)}`
                : `${formatDateLong(dailyFrom)} – ${formatDateLong(range.to)} · ${activeCurrency}`}
            </AppText>
            {dailyHasSpending ? (
              <>
                <DailyBarChart points={dailyPoints} currency={activeCurrency} />
                {peakDay ? (
                  <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 8 }}>
                    High-spending day: {formatDateLong(peakDay.date)} with {peakDay.count} {peakDay.count === 1 ? 'transaction' : 'transactions'}.
                  </AppText>
                ) : null}
              </>
            ) : (
              <EmptyState
                compact
                icon="calendar-outline"
                title="No daily spending to show"
                message="There are no expenses in this currency inside the daily chart window. Try a wider date range or another currency."
              />
            )}
          </Card>

          {/* E. Insights */}
          <SectionHeader
            title="Spending insights"
            style={{ marginTop: 22, marginBottom: 10 }}
          />
          <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: -6, marginBottom: 10 }}>
            Built only from the {rangeExpenses.length} {rangeExpenses.length === 1 ? 'transaction' : 'transactions'} in {activeCurrency} for this period.
          </AppText>
          <Card padding={16}>
            {insights.length === 0 ? (
              <EmptyState
                compact
                icon="bulb-outline"
                title="No insights yet"
                message={`There is not enough ${activeCurrency} spending in this range to find a pattern. Add an expense or change the filters.`}
              />
            ) : (
              insights.map((insight, index) => (
                <View key={insight.id}>
                  <View style={styles.insightRow}>
                    <IconBadge icon={insight.icon} color={TONE_COLORS[insight.tone]} size={42} iconSize={20} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.insightTop}>
                        <AppText variant="title" style={{ flex: 1 }} numberOfLines={2}>
                          {insight.title}
                        </AppText>
                        <AppText variant="amountSmall" color={colors.primaryDark} numberOfLines={1} style={{ marginLeft: 8, maxWidth: '48%' }} adjustsFontSizeToFit minimumFontScale={0.72}>
                          {insight.value}
                        </AppText>
                      </View>
                      <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 3, lineHeight: 19 }}>
                        {insight.description}
                      </AppText>
                    </View>
                  </View>
                  {index < insights.length - 1 ? <Divider /> : null}
                </View>
              ))
            )}
          </Card>

          <AppText variant="caption" color={colors.textMuted} center style={{ marginTop: 18 }}>
            Showing {activeCurrency} only. Change the currency at the top right.
          </AppText>
        </ScrollView>
      )}

      <SelectSheet
        visible={currencySheetOpen}
        onClose={() => setCurrencySheetOpen(false)}
        title="Choose currency"
        subtitle="Charts and insights never mix different currencies."
        options={currencyOptions}
        selectedValue={activeCurrency}
        onSelect={(value) => {
          setCurrencyCode(value);
          setSelectedCategory(null);
        }}
      />

      <CalendarModal
        visible={calendarTarget !== null}
        value={calendarTarget === 'from' ? customFrom : customTo}
        onChange={(iso) => {
          if (calendarTarget === 'from') {
            setCustomFrom(iso || null);
            if (iso && customTo && iso > customTo) setCustomTo(iso);
          } else {
            setCustomTo(iso || null);
          }
        }}
        onClose={() => setCalendarTarget(null)}
        title={calendarTarget === 'from' ? 'Select start date' : 'Select end date'}
        minDate={calendarTarget === 'to' ? customFrom : null}
        maxDate={calendarTarget === 'from' ? (customTo ?? nowISO) : nowISO}
        allowClear
        clearLabel="Clear date"
      />
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: {
      paddingHorizontal: 18,
      paddingTop: 4,
      paddingBottom: 130,
      width: '100%',
      maxWidth: 680,
      alignSelf: 'center',
    },
    emptyContent: {
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 130,
      width: '100%',
      maxWidth: 680,
      alignSelf: 'center',
    },
    currencyButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      height: 42,
      paddingHorizontal: 12,
      borderRadius: 14,
    },
    chipsRow: {
      gap: 8,
      paddingHorizontal: 18,
      paddingVertical: 2,
    },
    chip: {
      height: 38,
      paddingHorizontal: 14,
      borderRadius: 999,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rangeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 10,
      paddingHorizontal: 2,
    },
    customRangeRow: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 0,
    },
    summaryTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    currencyBadge: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
    },
    cardTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 12,
    },
    selectedHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    selectedDivider: {
      height: StyleSheet.hairlineWidth,
      marginTop: 12,
      marginBottom: 2,
    },
    insightRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      paddingVertical: 12,
    },
    insightTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
    },
  });
}
