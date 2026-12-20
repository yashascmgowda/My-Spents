import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeProvider';
import { useToast } from '@/contexts/ToastProvider';
import { useExpenses } from '@/hooks/useExpenses';
import { useCategories } from '@/hooks/useCategories';
import {
  buildDailyTrend,
  buildMonthlyTrend,
  filterExpenses,
  getAvailableCurrencies,
  getCategoryBreakdown,
  getHighestDay,
  getPeriodComparison,
  sumExpenses,
} from '@/lib/analytics';
import {
  addMonthsToKey,
  currentMonthKey,
  daysInMonthKey,
  elapsedDaysInMonth,
  formatDateWithWeekday,
  formatMonthLong,
  monthBounds,
  todayISO,
} from '@/lib/dates';
import { CURRENCY_PICKER_OPTIONS, getCurrency } from '@/lib/currencies';
import { exportExpensesToFile, type ExportFormat } from '@/lib/exportFiles';
import { formatCurrency, formatNumber, roundMoney } from '@/lib/format';
import type { Expense } from '@/lib/types';
import type { ThemeColors } from '@/theme/themes';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { InfoBanner } from '@/components/ui/FormBits';
import { IconBadge } from '@/components/ui/IconBadge';
import { MonthYearPickerModal } from '@/components/ui/MonthYearPickerModal';
import { ErrorView, LoadingView, Screen, ScreenHeader } from '@/components/ui/Screen';
import { SectionHeader } from '@/components/ui/BrandMark';
import { SelectSheet } from '@/components/ui/SelectSheet';
import { TrendPill } from '@/components/ui/TrendPill';
import { DailyBarChart } from '@/components/charts/DailyBarChart';
import { DonutChart } from '@/components/charts/DonutChart';
import { MonthComparisonBars } from '@/components/charts/MonthComparisonBars';
import { MonthlyBarChart } from '@/components/charts/MonthlyBarChart';

const MIN_MONTH_KEY = '1970-01';

export default function ReportsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const { profile } = useAuth();
  const { showToast } = useToast();
  const defaultCurrency = profile?.default_currency ?? 'INR';
  const today = todayISO();
  const currentMonth = currentMonthKey(today);

  const {
    data: expenses = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useExpenses();
  const { data: categories = [] } = useCategories();

  const [monthKey, setMonthKey] = useState(currentMonth);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [currencyCode, setCurrencyCode] = useState(defaultCurrency);
  const [currencySheetOpen, setCurrencySheetOpen] = useState(false);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);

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

  const bounds = useMemo(() => monthBounds(monthKey), [monthKey]);
  const reportExpenses = useMemo(
    () => filterExpenses(expenses, { from: bounds.from, to: bounds.to, currency: activeCurrency }),
    [expenses, bounds.from, bounds.to, activeCurrency],
  );
  const reportTotal = useMemo(() => sumExpenses(reportExpenses), [reportExpenses]);

  const slices = useMemo(
    () => getCategoryBreakdown(expenses, activeCurrency, bounds, categories),
    [expenses, activeCurrency, bounds, categories],
  );
  const comparison = useMemo(
    () => getPeriodComparison(expenses, monthKey, activeCurrency),
    [expenses, monthKey, activeCurrency],
  );
  const monthlyTrend = useMemo(
    () => buildMonthlyTrend(expenses, monthKey, 6, activeCurrency),
    [expenses, monthKey, activeCurrency],
  );

  const chartEnd = monthKey === currentMonth ? today : bounds.to;
  const dailyPoints = useMemo(
    () => buildDailyTrend(expenses, bounds.from, chartEnd, activeCurrency),
    [expenses, bounds.from, chartEnd, activeCurrency],
  );
  const dailyWithSpending = useMemo(
    () => dailyPoints.filter((point) => point.total > 0).slice().reverse(),
    [dailyPoints],
  );
  const peakDay = useMemo(() => getHighestDay(dailyPoints), [dailyPoints]);

  const averageDays = Math.max(1, monthKey === currentMonth ? elapsedDaysInMonth(monthKey, today) : daysInMonthKey(monthKey));
  const averageDaily = roundMoney(reportTotal / averageDays);

  const highestExpense = useMemo(
    () =>
      reportExpenses.reduce<Expense | null>((best, expense) => {
        if (!best || Number(expense.amount) > Number(best.amount)) return expense;
        return best;
      }, null),
    [reportExpenses],
  );

  const currencyOptions = useMemo(
    () =>
      CURRENCY_PICKER_OPTIONS.filter((option) =>
        availableCurrencies.some((currency) => currency.code === option.value),
      ),
    [availableCurrencies],
  );

  const currencyInfo = getCurrency(activeCurrency);
  const monthLabel = formatMonthLong(monthKey);

  const goToMonth = (nextMonthKey: string) => {
    if (nextMonthKey < MIN_MONTH_KEY || nextMonthKey > currentMonth) return;
    setMonthKey(nextMonthKey);
  };

  const handleExport = async (format: ExportFormat) => {
    if (exporting) return;
    if (reportExpenses.length === 0) {
      showToast(`No ${activeCurrency} transactions in ${monthLabel} to export.`, 'info');
      return;
    }
    setExporting(format);
    try {
      const { fileName } = await exportExpensesToFile(
        reportExpenses,
        `${monthKey}-${activeCurrency}`,
        format,
      );
      showToast(`Exported ${reportExpenses.length} transactions to ${fileName}.`, 'success');
    } catch (exportError) {
      showToast(
        exportError instanceof Error ? exportError.message : 'Could not export the report. Please try again.',
        'error',
      );
    } finally {
      setExporting(null);
    }
  };

  const stats: { label: string; value: string; caption: string; icon: string; color: string }[] = [
    {
      label: 'Transactions',
      value: formatNumber(reportExpenses.length),
      caption: 'In this month',
      icon: 'receipt-outline',
      color: '#0D9488',
    },
    {
      label: 'Average daily spend',
      value: formatCurrency(averageDaily, activeCurrency),
      caption:
        monthKey === currentMonth
          ? `Across ${averageDays} ${averageDays === 1 ? 'day' : 'days'} so far`
          : `Across ${averageDays} days`,
      icon: 'speedometer-outline',
      color: '#F97316',
    },
    {
      label: 'Highest expense',
      value: highestExpense ? formatCurrency(highestExpense.amount, activeCurrency) : '—',
      caption: highestExpense ? highestExpense.expense_name : 'No expenses in this month',
      icon: 'trending-up-outline',
      color: '#DB2777',
    },
    {
      label: 'Previous month',
      value: formatCurrency(comparison.previous, activeCurrency),
      caption: comparison.previousLabel,
      icon: 'calendar-outline',
      color: '#2563EB',
    },
  ];

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader
        title="Monthly reports"
        subtitle="Summary and export for any month"
        fallbackRoute="/(tabs)/settings"
        right={
          <Pressable
            onPress={() => setCurrencySheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Report currency ${activeCurrency}. Tap to change.`}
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
        <LoadingView message="Preparing your reports…" />
      ) : isError && expenses.length === 0 ? (
        <ErrorView
          title="Could not load reports"
          message={error instanceof Error ? error.message : 'Check your connection and try again.'}
          onRetry={() => void refetch()}
        />
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Month selector */}
          <Card padding={12} style={{ marginBottom: 12 }}>
            <View style={styles.monthRow}>
              <Pressable
                onPress={() => goToMonth(addMonthsToKey(monthKey, -1))}
                disabled={monthKey <= MIN_MONTH_KEY}
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                style={({ pressed }) => [
                  styles.monthArrow,
                  { backgroundColor: colors.surfaceMuted, opacity: monthKey <= MIN_MONTH_KEY ? 0.35 : pressed ? 0.7 : 1 },
                ]}
              >
                <Ionicons name="chevron-back" size={21} color={colors.text} />
              </Pressable>
              <Pressable
                onPress={() => setMonthPickerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`Selected month ${monthLabel}. Tap to change month and year.`}
                style={({ pressed }) => [styles.monthCenter, { opacity: pressed ? 0.7 : 1 }]}
              >
                <AppText variant="h3" numberOfLines={1}>
                  {monthLabel}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                  Tap to change month and year
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => goToMonth(addMonthsToKey(monthKey, 1))}
                disabled={monthKey >= currentMonth}
                accessibilityRole="button"
                accessibilityLabel="Next month"
                style={({ pressed }) => [
                  styles.monthArrow,
                  { backgroundColor: colors.surfaceMuted, opacity: monthKey >= currentMonth ? 0.35 : pressed ? 0.7 : 1 },
                ]}
              >
                <Ionicons name="chevron-forward" size={21} color={colors.text} />
              </Pressable>
            </View>
            {monthKey !== currentMonth ? (
              <Pressable
                onPress={() => setMonthKey(currentMonth)}
                accessibilityRole="button"
                hitSlop={6}
                style={({ pressed }) => [{ alignSelf: 'center', marginTop: 8, opacity: pressed ? 0.6 : 1 }]}
              >
                <AppText variant="caption" color={colors.primary} style={{ fontFamily: 'Manrope_700Bold' }}>
                  Jump to this month
                </AppText>
              </Pressable>
            ) : null}
          </Card>

          {/* Month hero */}
          <LinearGradient
            colors={[colors.primary, colors.secondary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.hero, { shadowColor: colors.primary }]}
          >
            <View pointerEvents="none" style={styles.heroCircle} />
            <View style={styles.heroTop}>
              <AppText variant="micro" color="rgba(255,255,255,0.8)" style={{ flex: 1 }}>
                TOTAL SPENT IN {monthLabel.toUpperCase()}
              </AppText>
              <View style={styles.heroBadge}>
                <AppText variant="caption" color="#FFFFFF" style={{ fontFamily: 'Manrope_700Bold' }}>
                  {activeCurrency}
                </AppText>
              </View>
            </View>
            <AppText
              color="#FFFFFF"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.62}
              style={styles.heroAmount}
            >
              {formatCurrency(reportTotal, activeCurrency)}
            </AppText>
            <View style={styles.heroTrendRow}>
              <TrendPill direction={comparison.direction} percentChange={comparison.percentChange} size="md" />
              <AppText variant="caption" color="rgba(255,255,255,0.86)" style={{ flex: 1 }} numberOfLines={2}>
                vs {comparison.previousLabel} ({formatCurrency(comparison.previous, activeCurrency)})
              </AppText>
            </View>
            <AppText variant="caption" color="rgba(255,255,255,0.8)" style={{ marginTop: 8 }}>
              {reportExpenses.length} {reportExpenses.length === 1 ? 'transaction' : 'transactions'} · Avg {formatCurrency(averageDaily, activeCurrency)}/day
            </AppText>
          </LinearGradient>

          {reportExpenses.length === 0 ? (
            <View style={{ marginTop: 12 }}>
              <InfoBanner
                message={`No ${activeCurrency} expenses are recorded in ${monthLabel}. Summary values are zero and there is nothing to export for this month.`}
              />
            </View>
          ) : null}

          {/* Key numbers */}
          <View style={styles.statsGrid}>
            {stats.map((stat) => (
              <Card key={stat.label} padding={14} style={styles.statCard}>
                <View style={styles.statTop}>
                  <IconBadge icon={stat.icon} color={stat.color} size={34} iconSize={17} />
                  <AppText variant="caption" color={colors.textMuted} numberOfLines={1} style={{ flex: 1, textAlign: 'right', marginLeft: 6 }}>
                    {stat.caption}
                  </AppText>
                </View>
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ marginTop: 10 }}>
                  {stat.label}
                </AppText>
                <AppText variant="h3" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.68} style={{ marginTop: 2 }}>
                  {stat.value}
                </AppText>
              </Card>
            ))}
          </View>

          {/* Month comparison */}
          <Card style={{ marginTop: 14 }}>
            <View style={styles.cardTitleRow}>
              <AppText variant="h3" style={{ flex: 1 }}>
                Month comparison
              </AppText>
              <TrendPill direction={comparison.direction} percentChange={comparison.percentChange} />
            </View>
            <MonthComparisonBars comparison={comparison} showTitle={false} />
          </Card>

          {/* Category-wise */}
          <Card style={{ marginTop: 14 }}>
            <SectionHeader title="Category-wise expenses" />
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: -6, marginBottom: 12 }}>
              {monthLabel} · {activeCurrency}
            </AppText>
            {slices.length > 0 ? (
              <DonutChart slices={slices} currency={activeCurrency} centerCaption={monthLabel} />
            ) : (
              <EmptyState
                compact
                icon="pie-chart-outline"
                title="No category spending"
                message={`Add ${activeCurrency} expenses in ${monthLabel} to see the category breakdown.`}
              />
            )}
          </Card>

          {/* Daily breakdown */}
          <Card style={{ marginTop: 14 }}>
            <SectionHeader title="Daily expense breakdown" />
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: -6, marginBottom: 12 }}>
              {monthLabel} · {activeCurrency}
            </AppText>
            {dailyWithSpending.length > 0 ? (
              <>
                <DailyBarChart points={dailyPoints} currency={activeCurrency} plotHeight={92} />
                {peakDay ? (
                  <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 8 }}>
                    Highest spending day: {formatDateWithWeekday(peakDay.date)} with {formatCurrency(peakDay.total, activeCurrency)}.
                  </AppText>
                ) : null}
                <View style={[styles.daysHeader, { borderTopColor: colors.border }]}>
                  <AppText variant="label" style={{ flex: 1 }}>
                    Days with spending
                  </AppText>
                  <AppText variant="caption" color={colors.textMuted}>
                    {dailyWithSpending.length} {dailyWithSpending.length === 1 ? 'day' : 'days'}
                  </AppText>
                </View>
                {dailyWithSpending.map((day, index) => {
                  const isPeak = peakDay?.date === day.date;
                  return (
                    <View key={day.date}>
                      <View style={styles.dayRow}>
                        <View
                          style={[
                            styles.dayDot,
                            { backgroundColor: isPeak ? colors.gold : colors.primary },
                          ]}
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <AppText variant="smallMedium" numberOfLines={1}>
                            {formatDateWithWeekday(day.date)}
                          </AppText>
                          <AppText variant="caption" color={colors.textMuted}>
                            {day.count} {day.count === 1 ? 'transaction' : 'transactions'}
                            {isPeak ? ' · peak day' : ''}
                          </AppText>
                        </View>
                        <AppText variant="smallMedium" numberOfLines={1}>
                          {formatCurrency(day.total, activeCurrency)}
                        </AppText>
                      </View>
                      {index < dailyWithSpending.length - 1 ? (
                        <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />
                      ) : null}
                    </View>
                  );
                })}
              </>
            ) : (
              <EmptyState
                compact
                icon="calendar-outline"
                title="No daily spending"
                message={`No ${activeCurrency} expenses are recorded in ${monthLabel}.`}
              />
            )}
          </Card>

          {/* Spending trend */}
          <Card style={{ marginTop: 14 }}>
            <SectionHeader title="Spending trend" />
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: -6, marginBottom: 12 }}>
              6 months ending {monthLabel} · {activeCurrency}
            </AppText>
            <MonthlyBarChart points={monthlyTrend} currency={activeCurrency} />
          </Card>

          {/* Export */}
          <Card style={{ marginTop: 14 }}>
            <SectionHeader title="Export this month" />
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: -6, marginBottom: 12, lineHeight: 18 }}>
              Includes {reportExpenses.length} {reportExpenses.length === 1 ? 'transaction' : 'transactions'} for {monthLabel} in {activeCurrency}. Each file contains the real records with name, amount, currency, category, date, payment method, notes and timestamps.
            </AppText>
            <View style={styles.exportRow}>
              <View style={{ flex: 1 }}>
                <Button
                  label="Export CSV"
                  icon="document-text-outline"
                  variant="secondary"
                  onPress={() => void handleExport('csv')}
                  loading={exporting === 'csv'}
                  disabled={exporting !== null}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label="Export Excel"
                  icon="grid-outline"
                  variant="secondary"
                  onPress={() => void handleExport('xlsx')}
                  loading={exporting === 'xlsx'}
                  disabled={exporting !== null}
                />
              </View>
            </View>
            {exporting ? (
              <View style={styles.exportingRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <AppText variant="caption" color={colors.textSecondary}>
                  Preparing your file…
                </AppText>
              </View>
            ) : null}
            <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 10, lineHeight: 17 }}>
              On phones, the system share sheet opens so you can save or send the file. On the web, the file downloads directly.
            </AppText>
          </Card>

          <Button
            label="Open categories"
            variant="ghost"
            size="sm"
            icon="pricetags-outline"
            onPress={() => router.push('/categories')}
            style={{ marginTop: 8 }}
          />
        </ScrollView>
      )}

      <MonthYearPickerModal
        visible={monthPickerOpen}
        value={monthKey}
        onChange={setMonthKey}
        onClose={() => setMonthPickerOpen(false)}
        title="Select report month"
        maxMonthKey={currentMonth}
      />

      <SelectSheet
        visible={currencySheetOpen}
        onClose={() => setCurrencySheetOpen(false)}
        title="Report currency"
        subtitle="Reports and exports never mix currencies."
        options={currencyOptions}
        selectedValue={activeCurrency}
        onSelect={setCurrencyCode}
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
    currencyButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      height: 42,
      paddingHorizontal: 12,
      borderRadius: 14,
    },
    monthRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    monthArrow: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    monthCenter: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 4,
    },
    hero: {
      borderRadius: 24,
      padding: 18,
      overflow: 'hidden',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.22,
      shadowRadius: 18,
      elevation: 4,
    },
    heroCircle: {
      position: 'absolute',
      width: 170,
      height: 170,
      borderRadius: 85,
      backgroundColor: 'rgba(255,255,255,0.08)',
      top: -80,
      right: -50,
    },
    heroTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    heroBadge: {
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: 'rgba(255,255,255,0.18)',
    },
    heroAmount: {
      fontFamily: 'Manrope_800ExtraBold',
      fontSize: 34,
      lineHeight: 42,
      letterSpacing: -0.7,
      marginTop: 8,
      color: '#FFFFFF',
    },
    heroTrendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 8,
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
    cardTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 12,
    },
    daysHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: StyleSheet.hairlineWidth,
      marginTop: 14,
      paddingTop: 12,
      marginBottom: 4,
    },
    dayRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 9,
    },
    dayDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    rowDivider: {
      height: StyleSheet.hairlineWidth,
      marginLeft: 18,
    },
    exportRow: {
      flexDirection: 'row',
      gap: 10,
    },
    exportingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 10,
    },
  });
}
