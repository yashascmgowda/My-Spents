import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeProvider';
import { useExpenses } from '@/hooks/useExpenses';
import { useCategories } from '@/hooks/useCategories';
import {
  groupExpenses,
  groupTotalsByCurrency,
  type CurrencyTotal,
} from '@/lib/analytics';
import { CURRENCY_PICKER_OPTIONS } from '@/lib/currencies';
import {
  addDaysISO,
  formatMonthLong,
  formatShortDate,
  getPresetRange,
  monthKeyFromISO,
  todayISO,
} from '@/lib/dates';
import { formatCurrency } from '@/lib/format';
import { PAYMENT_METHOD_OPTIONS, paymentMethodIcon } from '@/lib/payments';
import type { Expense, PaymentMethod } from '@/lib/types';
import { AppText } from '@/components/ui/AppText';
import { CalendarModal } from '@/components/ui/CalendarModal';
import { Card } from '@/components/ui/Card';
import { DateField } from '@/components/ui/DateField';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { ErrorView, LoadingView, Screen, ScreenHeader } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SelectOption, SelectSheet } from '@/components/ui/SelectSheet';
import { TransactionRow } from '@/components/TransactionRow';
import type { ThemeColors } from '@/theme/themes';

type DateFilter = 'all' | 'this_month' | 'last_month' | 'last_7_days' | 'custom';
type SortOption = 'newest' | 'oldest' | 'highest' | 'lowest';
type GroupMode = 'day' | 'month';
type SheetName = 'category' | 'method' | 'currency' | 'date' | 'sort' | null;

const DATE_FILTER_LABELS: Record<DateFilter, string> = {
  all: 'All dates',
  this_month: 'This month',
  last_month: 'Last month',
  last_7_days: 'Last 7 days',
  custom: 'Custom range',
};

const SORT_LABELS: Record<SortOption, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  highest: 'Highest first',
  lowest: 'Lowest first',
};

function groupHeading(key: string, mode: GroupMode, nowISO: string): string {
  if (mode === 'month') return formatMonthLong(key);
  if (key === nowISO) return 'Today';
  if (key === addDaysISO(nowISO, -1)) return 'Yesterday';
  try {
    const parsed = new Date(`${key}T00:00:00`);
    const weekday = parsed.toLocaleDateString('en-GB', { weekday: 'short' });
    return `${weekday}, ${formatShortDate(key)}`;
  } catch {
    return formatShortDate(key);
  }
}

export default function TransactionsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const { profile } = useAuth();
  const defaultCurrency = profile?.default_currency ?? 'INR';

  const {
    data: expenses = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useExpenses();
  const { data: categories = [] } = useCategories();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [methodFilter, setMethodFilter] = useState<PaymentMethod | null>(null);
  const [currencyFilter, setCurrencyFilter] = useState<string | null>(null);
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [customFrom, setCustomFrom] = useState<string | null>(null);
  const [customTo, setCustomTo] = useState<string | null>(null);
  const [sort, setSort] = useState<SortOption>('newest');
  const [groupMode, setGroupMode] = useState<GroupMode>('day');
  const [activeSheet, setActiveSheet] = useState<SheetName>(null);
  const [calendarTarget, setCalendarTarget] = useState<'from' | 'to' | null>(null);

  const nowISO = todayISO();

  const dateBounds = useMemo(() => {
    if (dateFilter === 'all') return { from: null as string | null, to: null as string | null };
    if (dateFilter === 'custom') {
      let from = customFrom;
      let to = customTo;
      if (from && to && from > to) {
        const temp = from;
        from = to;
        to = temp;
      }
      return { from, to };
    }
    if (dateFilter === 'last_7_days') {
      return { from: addDaysISO(nowISO, -6), to: nowISO };
    }
    return getPresetRange(dateFilter, nowISO, expenses);
  }, [dateFilter, customFrom, customTo, nowISO, expenses]);

  const availableCurrencies = useMemo(() => {
    const set = new Set<string>([defaultCurrency]);
    for (const expense of expenses) set.add(expense.currency);
    return Array.from(set).sort((a, b) => (a === defaultCurrency ? -1 : b === defaultCurrency ? 1 : a.localeCompare(b)));
  }, [expenses, defaultCurrency]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = expenses.filter((expense) => {
      if (q && !expense.expense_name.toLowerCase().includes(q)) return false;
      if (categoryFilter && expense.category !== categoryFilter) return false;
      if (methodFilter && expense.payment_method !== methodFilter) return false;
      if (currencyFilter && expense.currency !== currencyFilter) return false;
      if (dateBounds.from && expense.transaction_date < dateBounds.from) return false;
      if (dateBounds.to && expense.transaction_date > dateBounds.to) return false;
      return true;
    });

    const sorted = [...rows];
    sorted.sort((a, b) => {
      if (sort === 'highest' || sort === 'lowest') {
        const diff = Number(a.amount) - Number(b.amount);
        if (sort === 'highest') {
          if (diff !== 0) return -diff;
        } else if (diff !== 0) {
          return diff;
        }
      }
      if (a.transaction_date !== b.transaction_date) {
        return sort === 'oldest'
          ? a.transaction_date < b.transaction_date ? -1 : 1
          : a.transaction_date > b.transaction_date ? -1 : 1;
      }
      if (a.created_at !== b.created_at) {
        return sort === 'oldest'
          ? a.created_at < b.created_at ? -1 : 1
          : a.created_at > b.created_at ? -1 : 1;
      }
      return b.id.localeCompare(a.id);
    });
    return sorted;
  }, [expenses, search, categoryFilter, methodFilter, currencyFilter, dateBounds, sort]);

  const groups = useMemo(() => {
    if (groupMode === 'month') {
      const monthGroups = new Map<string, Expense[]>();
      for (const expense of filtered) {
        const key = monthKeyFromISO(expense.transaction_date);
        const list = monthGroups.get(key) ?? [];
        list.push(expense);
        monthGroups.set(key, list);
      }
      return Array.from(monthGroups.entries()).map(([key, items]) => ({ key, items }));
    }
    return groupExpenses(filtered, 'day');
  }, [filtered, groupMode]);

  const totals = useMemo(() => groupTotalsByCurrency(filtered, defaultCurrency), [filtered, defaultCurrency]);
  const activeFilterCount =
    (categoryFilter ? 1 : 0) +
    (methodFilter ? 1 : 0) +
    (currencyFilter ? 1 : 0) +
    (dateFilter !== 'all' ? 1 : 0);

  const resetFilters = useCallback(() => {
    setSearch('');
    setCategoryFilter(null);
    setMethodFilter(null);
    setCurrencyFilter(null);
    setDateFilter('all');
    setCustomFrom(null);
    setCustomTo(null);
  }, []);

  const openExpense = (expense: Expense) => {
    router.push(`/expense-form?id=${expense.id}` as never);
  };

  const categoryOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: 'All categories', icon: 'grid-outline', color: colors.primary },
      ...categories.map((category) => ({
        value: category.name,
        label: category.name,
        icon: category.icon as SelectOption['icon'],
        color: category.color,
      })),
    ],
    [categories, colors.primary],
  );

  const methodOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: 'All payment methods', icon: 'wallet-outline', color: colors.primary },
      ...PAYMENT_METHOD_OPTIONS.map((method) => ({
        value: method.value,
        label: method.label,
        subtitle: method.caption,
        icon: method.icon,
      })),
    ],
    [colors.primary],
  );

  const currencyOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: 'All currencies', subtitle: 'Totals stay separate for each currency', icon: 'globe-outline' },
      ...CURRENCY_PICKER_OPTIONS.filter((option) => availableCurrencies.includes(option.value)),
    ],
    [availableCurrencies],
  );

  const dateOptions: SelectOption[] = [
    { value: 'all', label: 'All dates', icon: 'infinite-outline' },
    { value: 'this_month', label: 'This month', icon: 'calendar-outline' },
    { value: 'last_month', label: 'Last month', icon: 'calendar-outline' },
    { value: 'last_7_days', label: 'Last 7 days', icon: 'calendar-outline' },
    { value: 'custom', label: 'Custom range', subtitle: 'Pick a start date and an end date', icon: 'options-outline' },
  ];

  const sortOptions: SelectOption[] = [
    { value: 'newest', label: 'Newest first', subtitle: 'Latest date at the top', icon: 'arrow-down-outline' },
    { value: 'oldest', label: 'Oldest first', subtitle: 'Earliest date at the top', icon: 'arrow-up-outline' },
    { value: 'highest', label: 'Highest amount', subtitle: 'Largest amount first', icon: 'trending-up-outline' },
    { value: 'lowest', label: 'Lowest amount', subtitle: 'Smallest amount first', icon: 'trending-down-outline' },
  ];

  const dateChipLabel =
    dateFilter === 'custom'
      ? `${customFrom ? formatShortDate(customFrom) : 'From'} – ${customTo ? formatShortDate(customTo) : 'To'}`
      : DATE_FILTER_LABELS[dateFilter];

  const categoryMeta = categories.find((category) => category.name === categoryFilter);
  const categoryChipLabel = categoryFilter ?? 'Category';
  const currencyChipLabel = currencyFilter ?? 'Currency';

  const pills: {
    key: Exclude<SheetName, null>;
    label: string;
    icon: SelectOption['icon'];
    iconColor?: string;
    active: boolean;
  }[] = [
    {
      key: 'category',
      label: categoryChipLabel,
      icon: categoryFilter && categoryMeta ? (categoryMeta.icon as SelectOption['icon']) : 'grid-outline',
      iconColor: categoryFilter && categoryMeta ? categoryMeta.color : undefined,
      active: !!categoryFilter,
    },
    {
      key: 'method',
      label: methodFilter ?? 'Payment',
      icon: paymentMethodIcon(methodFilter),
      active: !!methodFilter,
    },
    { key: 'currency', label: currencyChipLabel, icon: 'cash-outline', active: !!currencyFilter },
    { key: 'date', label: dateChipLabel, icon: 'calendar-outline', active: dateFilter !== 'all' },
    { key: 'sort', label: SORT_LABELS[sort], icon: 'swap-vertical-outline', active: false },
  ];

  const renderTotals = (items: CurrencyTotal[], large = false) => {
    if (items.length === 0) {
      return (
        <AppText variant={large ? 'h2' : 'title'} color={colors.textSecondary}>
          {formatCurrency(0, currencyFilter ?? defaultCurrency)}
        </AppText>
      );
    }
    if (items.length === 1) {
      return (
        <AppText variant={large ? 'h2' : 'title'} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {formatCurrency(items[0].total, items[0].currency)}
        </AppText>
      );
    }
    return (
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        {items.map((item) => (
          <AppText key={item.currency} variant={large ? 'title' : 'smallMedium'} numberOfLines={1}>
            {formatCurrency(item.total, item.currency)}
          </AppText>
        ))}
      </View>
    );
  };

  return (
    <Screen edges={['top']}>
      <ScreenHeader
        title="Transactions"
        subtitle="Every expense you have recorded"
        showBack={false}
        right={
          <Pressable
            onPress={() => router.push('/lending')}
            accessibilityRole="button"
            accessibilityLabel="Money lent and received"
            style={({ pressed }) => [styles.lendButton, { backgroundColor: colors.primarySoft, opacity: pressed ? 0.7 : 1 }]}
          >
            <Ionicons name="people-outline" size={17} color={colors.primary} />
            <AppText variant="smallMedium" color={colors.primary}>
              Lent
            </AppText>
          </Pressable>
        }
      />

      {isLoading && expenses.length === 0 ? (
        <LoadingView message="Loading transactions…" />
      ) : isError && expenses.length === 0 ? (
        <ErrorView
          title="Could not load transactions"
          message={error instanceof Error ? error.message : 'Check your connection and try again.'}
          onRetry={() => void refetch()}
        />
      ) : expenses.length === 0 ? (
        <ScrollView contentContainerStyle={styles.emptyContent}>
          <Card>
            <EmptyState
              icon="receipt-outline"
              title="No transactions yet"
              message="Add your first expense. It will show here with search, filters and monthly totals."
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
          keyboardShouldPersistTaps="handled"
        >
          <Input
            value={search}
            onChangeText={setSearch}
            placeholder="Search expenses by name"
            leftIcon="search-outline"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            containerStyle={{ gap: 0 }}
            rightAccessory={
              search.length > 0 ? (
                <Pressable
                  onPress={() => setSearch('')}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  hitSlop={10}
                  style={({ pressed }) => [{ padding: 4, opacity: pressed ? 0.6 : 1 }]}
                >
                  <Ionicons name="close-circle" size={19} color={colors.textMuted} />
                </Pressable>
              ) : null
            }
          />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pillRow}
            style={{ marginHorizontal: -18 }}
          >
            {pills.map((pill) => (
              <Pressable
                key={pill.key}
                onPress={() => setActiveSheet(pill.key)}
                accessibilityRole="button"
                accessibilityLabel={`${pill.key === 'sort' ? 'Sort' : 'Filter'}: ${pill.label}`}
                style={({ pressed }) => [
                  styles.pill,
                  {
                    backgroundColor: pill.active ? colors.primarySoft : colors.surface,
                    borderColor: pill.active ? colors.primaryBorder : colors.border,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Ionicons name={pill.icon ?? 'funnel-outline'} size={15} color={pill.iconColor ?? (pill.active ? colors.primary : colors.textSecondary)} />
                <AppText
                  variant="smallMedium"
                  color={pill.active ? colors.primaryDark : colors.text}
                  numberOfLines={1}
                  style={{ maxWidth: 150 }}
                >
                  {pill.label}
                </AppText>
                <Ionicons name="chevron-down" size={14} color={pill.active ? colors.primary : colors.textMuted} />
              </Pressable>
            ))}
          </ScrollView>

          {dateFilter === 'custom' ? (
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
                Showing expenses inside this date range. Tap a date to change it.
              </AppText>
            </Card>
          ) : null}

          {activeFilterCount > 0 || search.trim().length > 0 ? (
            <View style={styles.activeRow}>
              <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                {activeFilterCount > 0
                  ? `${activeFilterCount} ${activeFilterCount === 1 ? 'filter' : 'filters'} active`
                  : 'Searching by name'}
                {search.trim().length > 0 && activeFilterCount > 0 ? ' · search applied' : ''}
              </AppText>
              <Pressable onPress={resetFilters} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [{ opacity: pressed ? 0.6 : 1 }]}>
                <AppText variant="smallMedium" color={colors.primary}>
                  Clear all
                </AppText>
              </Pressable>
            </View>
          ) : null}

          {/* Period total, always separated by currency */}
          <Card padding={16} style={{ marginTop: 12 }}>
            <View style={styles.totalTop}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="micro" color={colors.textMuted}>
                  {filtered.length === 0 ? 'TOTAL' : 'TOTAL FOR SELECTION'}
                </AppText>
                <View style={{ marginTop: 4 }}>{renderTotals(totals, true)}</View>
                <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 3 }}>
                  {totals.length === 1
                    ? `${totals[0].currency} · ${totals[0].count} ${totals[0].count === 1 ? 'transaction' : 'transactions'}`
                    : totals.length > 1
                      ? 'Separate totals by currency. No exchange rate is applied.'
                      : `${filtered.length} of ${expenses.length} transactions`}
                </AppText>
              </View>
              <View style={styles.totalCount}>
                <AppText variant="micro" color={colors.textMuted}>
                  SHOWING
                </AppText>
                <AppText variant="h2" style={{ marginTop: 2 }}>
                  {filtered.length}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  of {expenses.length}
                </AppText>
              </View>
            </View>
          </Card>

          <View style={styles.listControls}>
            <AppText variant="smallMedium" color={colors.textSecondary} style={{ flex: 1 }}>
              Group by {groupMode === 'day' ? 'day' : 'month'}
            </AppText>
            <View style={{ width: 170 }}>
              <SegmentedControl<GroupMode>
                options={[
                  { label: 'Daily', value: 'day' },
                  { label: 'Monthly', value: 'month' },
                ]}
                value={groupMode}
                onChange={setGroupMode}
              />
            </View>
          </View>

          {filtered.length === 0 ? (
            <Card>
              <EmptyState
                icon="search-outline"
                title="No matching transactions"
                message="No expenses match your search and filters together. Try a different name or clear some filters."
                actionLabel="Clear all filters"
                onAction={resetFilters}
              />
            </Card>
          ) : (
            groups.map((group) => {
              const groupTotals = groupTotalsByCurrency(group.items, defaultCurrency);
              return (
                <View key={group.key} style={{ marginBottom: 12 }}>
                  <View style={styles.groupHeader}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <AppText variant="title" numberOfLines={1}>
                        {groupHeading(group.key, groupMode, nowISO)}
                      </AppText>
                      <AppText variant="caption" color={colors.textMuted}>
                        {group.items.length} {group.items.length === 1 ? 'transaction' : 'transactions'}
                      </AppText>
                    </View>
                    <View style={{ marginLeft: 10, maxWidth: '55%' }}>
                      {groupTotals.length <= 1 ? (
                        renderTotals(groupTotals, false)
                      ) : (
                        <View style={{ alignItems: 'flex-end', gap: 1 }}>
                          {groupTotals.map((item) => (
                            <AppText key={item.currency} variant="caption" color={colors.textSecondary}>
                              {formatCurrency(item.total, item.currency)}
                            </AppText>
                          ))}
                        </View>
                      )}
                    </View>
                  </View>
                  <Card padding={14} style={{ paddingVertical: 4 }}>
                    {group.items.map((expense, index) => (
                      <View key={expense.id}>
                        <TransactionRow
                          expense={expense}
                          categories={categories}
                          onPress={() => openExpense(expense)}
                          showDescription
                        />
                        {index < group.items.length - 1 ? (
                          <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />
                        ) : null}
                      </View>
                    ))}
                  </Card>
                </View>
              );
            })
          )}

          {filtered.length > 0 ? (
            <AppText variant="caption" color={colors.textMuted} center style={{ marginTop: 2 }}>
              Tap a transaction to edit or delete it.
            </AppText>
          ) : null}
        </ScrollView>
      )}

      {/* Filter sheets */}
      <SelectSheet
        visible={activeSheet === 'category'}
        onClose={() => setActiveSheet(null)}
        title="Filter by category"
        options={categoryOptions}
        selectedValue={categoryFilter ?? 'all'}
        onSelect={(value) => setCategoryFilter(value === 'all' ? null : value)}
        searchable={categoryOptions.length > 8}
      />
      <SelectSheet
        visible={activeSheet === 'method'}
        onClose={() => setActiveSheet(null)}
        title="Filter by payment method"
        options={methodOptions}
        selectedValue={methodFilter ?? 'all'}
        onSelect={(value) => setMethodFilter(value === 'all' ? null : (value as PaymentMethod))}
      />
      <SelectSheet
        visible={activeSheet === 'currency'}
        onClose={() => setActiveSheet(null)}
        title="Filter by currency"
        subtitle="Different currencies are never added together."
        options={currencyOptions}
        selectedValue={currencyFilter ?? 'all'}
        onSelect={(value) => setCurrencyFilter(value === 'all' ? null : value)}
      />
      <SelectSheet
        visible={activeSheet === 'date'}
        onClose={() => setActiveSheet(null)}
        title="Filter by date"
        options={dateOptions}
        selectedValue={dateFilter}
        onSelect={(value) => {
          const next = value as DateFilter;
          setDateFilter(next);
          if (next === 'custom') {
            setCustomFrom((current) => current ?? addDaysISO(nowISO, -30));
            setCustomTo((current) => current ?? nowISO);
          }
        }}
      />
      <SelectSheet
        visible={activeSheet === 'sort'}
        onClose={() => setActiveSheet(null)}
        title="Sort transactions"
        options={sortOptions}
        selectedValue={sort}
        onSelect={(value) => setSort(value as SortOption)}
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
    lendButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      height: 42,
      paddingHorizontal: 13,
      borderRadius: 14,
    },
    pillRow: {
      gap: 8,
      paddingHorizontal: 18,
      paddingVertical: 2,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      height: 40,
      paddingHorizontal: 12,
      borderRadius: 13,
      borderWidth: 1,
    },
    customRangeRow: {
      flexDirection: 'row',
      gap: 10,
    },
    activeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginTop: 10,
      paddingHorizontal: 2,
    },
    totalTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
    },
    totalCount: {
      alignItems: 'flex-end',
      minWidth: 58,
    },
    listControls: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginTop: 16,
      marginBottom: 12,
    },
    groupHeader: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      paddingHorizontal: 4,
      marginBottom: 7,
    },
    rowDivider: {
      height: StyleSheet.hairlineWidth,
      marginLeft: 56,
    },
  });
}
