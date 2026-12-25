import React, { useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeProvider';
import { useToast } from '@/contexts/ToastProvider';
import { useUpdates } from '@/contexts/UpdateProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { useExpenses } from '@/hooks/useExpenses';
import { CURRENCY_PICKER_OPTIONS, getCurrency } from '@/lib/currencies';
import { exportExpensesToFile, type ExportFormat } from '@/lib/exportFiles';
import { formatNumber } from '@/lib/format';
import type { ProfileUpdate } from '@/lib/types';
import { THEME_OPTIONS, type ThemeColors, type ThemeKey } from '@/theme/themes';
import { AppText } from '@/components/ui/AppText';
import { Avatar, BrandMark, Divider } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormErrorBanner } from '@/components/ui/FormBits';
import { ErrorView, LoadingView, Screen, ScreenHeader } from '@/components/ui/Screen';
import { SelectOption, SelectSheet } from '@/components/ui/SelectSheet';

type NotificationKey = 'notify_daily_reminder' | 'notify_monthly_summary' | 'notify_repayment_due';

interface SettingsRowProps {
  icon: string;
  iconColor?: string;
  label: string;
  subtitle?: string;
  onPress?: () => void;
  right?: ReactNode;
  destructive?: boolean;
  last?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}

function SettingsRow({
  icon,
  iconColor,
  label,
  subtitle,
  onPress,
  right,
  destructive = false,
  last = false,
  disabled = false,
  accessibilityLabel,
}: SettingsRowProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const tint = destructive ? colors.danger : iconColor ?? colors.primary;
  const content = (
    <>
      <View style={[styles.rowIcon, { backgroundColor: destructive ? colors.dangerSoft : colors.surfaceMuted }]}>
        <Ionicons name={icon as React.ComponentProps<typeof Ionicons>['name']} size={18} color={tint} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="title" color={destructive ? colors.danger : colors.text} numberOfLines={1}>
          {label}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={2} style={{ marginTop: 2, lineHeight: 17 }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <View style={styles.rowRight}>
        {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null)}
      </View>
    </>
  );

  return (
    <>
      {onPress ? (
        <Pressable
          onPress={onPress}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityState={{ disabled }}
          style={({ pressed }) => [styles.row, { opacity: disabled ? 0.55 : pressed ? 0.65 : 1 }]}
        >
          {content}
        </Pressable>
      ) : (
        <View style={styles.row} accessible accessibilityLabel={accessibilityLabel ?? label}>
          {content}
        </View>
      )}
      {!last ? (
        <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />
      ) : null}
    </>
  );
}

function ValuePill({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View style={[stylesStatic.valuePill, { backgroundColor: colors.primarySoft }]}>
        <AppText variant="caption" color={colors.primaryDark} style={{ fontFamily: 'Manrope_700Bold' }}>
          {text}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
    </View>
  );
}

export default function SettingsScreen() {
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const { showToast } = useToast();
  const confirm = useConfirm();
  const { checkForUpdates, downloadUpdate, restartToApply, appUpdateAvailable, openAppUpdate } = useUpdates();

  const { profile, user, profileLoading, profileError, refreshProfile, updateProfile, signOut } = useAuth();
  const { data: expenses = [] } = useExpenses();

  const [currencySheetOpen, setCurrencySheetOpen] = useState(false);
  const [themeSheetOpen, setThemeSheetOpen] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const defaultCurrency = profile?.default_currency ?? 'INR';
  const defaultCurrencyInfo = getCurrency(defaultCurrency);

  const themeOptions: SelectOption[] = useMemo(
    () =>
      THEME_OPTIONS.map((option) => ({
        value: option.key,
        label: option.name,
        subtitle: option.description,
        icon: 'color-palette-outline',
        color: colors.primary,
      })),
    [colors.primary],
  );

  const savePreference = async (
    key: string,
    patch: ProfileUpdate,
    successMessage: string,
  ) => {
    if (savingKey) return;
    setSavingKey(key);
    setError(null);
    try {
      await updateProfile(patch);
      showToast(successMessage, 'success');
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'Could not save this preference. Please try again.';
      setError(message);
      showToast(message, 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const toggleNotification = (key: NotificationKey, label: string, value: boolean) => {
    const patch: ProfileUpdate = {};
    patch[key] = value;
    void savePreference(key, patch, `${label} ${value ? 'turned on' : 'turned off'}.`);
  };

  const handleExport = async (format: ExportFormat) => {
    if (exporting) return;
    if (expenses.length === 0) {
      showToast('There are no transactions to export yet.', 'info');
      return;
    }
    setExporting(format);
    try {
      const { fileName } = await exportExpensesToFile(expenses, 'all-transactions', format);
      showToast(`Exported ${expenses.length} transactions to ${fileName}.`, 'success');
    } catch (exportError) {
      showToast(
        exportError instanceof Error ? exportError.message : 'Could not export your data. Please try again.',
        'error',
      );
    } finally {
      setExporting(null);
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    const ok = await confirm({
      title: 'Log out of My Spents?',
      message: 'You will need to log in again to see your records. Your data stays safe in your account.',
      confirmLabel: 'Log out',
      cancelLabel: 'Stay logged in',
      destructive: true,
    });
    if (!ok) return;
    setLoggingOut(true);
    try {
      await signOut();
      showToast('You have been logged out.', 'info');
    } catch (logoutError) {
      showToast(logoutError instanceof Error ? logoutError.message : 'Could not log out. Please try again.', 'error');
    } finally {
      setLoggingOut(false);
    }
  };

  const handleCheckUpdates = async () => {
    if (checkingUpdates) return;
    if (appUpdateAvailable) {
      const ok = await confirm({
        title: 'New app version ready',
        message:
          'Install the new app file once. The new logo shows on your phone after the install. Your data stays safe.',
        confirmLabel: 'Download',
        cancelLabel: 'Later',
      });
      if (!ok) return;
      const opened = await openAppUpdate();
      if (opened) {
        showToast('Download opened. Open the file to install the update.', 'info');
      } else {
        showToast('Could not open the download. Please try again.', 'error');
      }
      return;
    }
    setCheckingUpdates(true);
    try {
      const result = await checkForUpdates();
      if (result === 'available') {
        const downloaded = await downloadUpdate();
        if (!downloaded) {
          showToast('Could not download the update. Please try again.', 'error');
          return;
        }
        const ok = await confirm({
          title: 'Update ready',
          message: 'A new version has been downloaded. Restart now to apply it?',
          confirmLabel: 'Restart',
          cancelLabel: 'Later',
        });
        if (ok) await restartToApply();
      } else if (result === 'latest') {
        showToast('You are on the latest version.', 'success');
      } else if (result === 'unavailable') {
        showToast('Updates are not available in this build.', 'info');
      } else {
        showToast('Could not check for updates. Please try again.', 'error');
      }
    } finally {
      setCheckingUpdates(false);
    }
  };

  if (!profile) {
    return (
      <Screen edges={['top']}>
        <ScreenHeader title="Settings" subtitle="Profile, preferences and data" showBack={false} />
        {profileLoading ? (
          <LoadingView message="Loading your settings…" />
        ) : (
          <ErrorView
            title="Settings are not available"
            message={profileError ?? 'Your profile could not be loaded. Check your connection and try again.'}
            onRetry={refreshProfile}
          />
        )}
      </Screen>
    );
  }

  const initialsName = profile.full_name || user?.email || 'My Spents';

  return (
    <Screen edges={['top']}>
      <ScreenHeader title="Settings" subtitle="Profile, preferences and data" showBack={false} />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <FormErrorBanner message={error} />

        {/* Profile card */}
        <Card padding={16}>
          <View style={styles.profileRow}>
            <Avatar name={initialsName} size={58} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="h3" numberOfLines={1}>
                {profile.full_name || 'My Spents user'}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ marginTop: 2 }}>
                {profile.email || user?.email}
              </AppText>
              <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 2 }}>
                Default currency: {defaultCurrencyInfo.code} ({defaultCurrencyInfo.symbol})
              </AppText>
            </View>
            <Button
              label="Edit"
              variant="secondary"
              size="sm"
              icon="create-outline"
              fullWidth={false}
              onPress={() => router.push('/profile')}
            />
          </View>
        </Card>

        {/* Account */}
        <AppText variant="h3" style={styles.sectionTitle}>
          Account
        </AppText>
        <Card padding={14} style={{ paddingVertical: 4 }}>
          <SettingsRow
            icon="person-outline"
            label="Edit profile"
            subtitle="Update your full name and view your account email"
            onPress={() => router.push('/profile')}
          />
          <SettingsRow
            icon="key-outline"
            label="Change password"
            subtitle="Verify your current password, then set a new one"
            onPress={() => router.push('/change-password')}
          />
          <SettingsRow
            icon="log-out-outline"
            label="Log out"
            subtitle="Sign out securely on this device"
            destructive
            last
            disabled={loggingOut || savingKey !== null}
            onPress={() => void handleLogout()}
            right={
              loggingOut ? <ActivityIndicator size="small" color={colors.danger} /> : undefined
            }
          />
        </Card>

        {/* Preferences */}
        <AppText variant="h3" style={styles.sectionTitle}>
          Preferences
        </AppText>
        <Card padding={14} style={{ paddingVertical: 4 }}>
          <SettingsRow
            icon="cash-outline"
            label="Default currency"
            subtitle="Main currency for dashboard totals. Existing transactions keep their own currency."
            onPress={() => setCurrencySheetOpen(true)}
            disabled={savingKey !== null}
            accessibilityLabel={`Default currency ${defaultCurrency}. Tap to change.`}
            right={
              savingKey === 'default_currency' ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <ValuePill text={defaultCurrency} />
              )
            }
          />
          <SettingsRow
            icon="color-palette-outline"
            label="Theme"
            subtitle={`${theme.name} · ${theme.description}`}
            onPress={() => setThemeSheetOpen(true)}
            disabled={savingKey !== null}
            last
            accessibilityLabel={`Theme ${theme.name}. Tap to change.`}
            right={
              savingKey === 'theme' ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <ValuePill text={theme.name} />
              )
            }
          />
        </Card>

        {/* Notifications */}
        <AppText variant="h3" style={styles.sectionTitle}>
          Notifications
        </AppText>
        <Card padding={14} style={{ paddingVertical: 4 }}>
          <SettingsRow
            icon="sunny-outline"
            label="Daily expense reminder"
            subtitle="Prefer a daily reminder to record today's spending"
            accessibilityLabel="Daily expense reminder preference"
            right={
              <Switch
                value={profile.notify_daily_reminder}
                onValueChange={(value) => toggleNotification('notify_daily_reminder', 'Daily expense reminder', value)}
                disabled={savingKey !== null}
                trackColor={{ false: colors.track, true: colors.primary }}
                thumbColor="#FFFFFF"
                ios_backgroundColor={colors.track}
                accessibilityLabel="Daily expense reminder"
              />
            }
          />
          <SettingsRow
            icon="calendar-number-outline"
            label="Monthly summary"
            subtitle="Prefer a recap of each month's spending and trends"
            accessibilityLabel="Monthly summary preference"
            right={
              <Switch
                value={profile.notify_monthly_summary}
                onValueChange={(value) => toggleNotification('notify_monthly_summary', 'Monthly summary', value)}
                disabled={savingKey !== null}
                trackColor={{ false: colors.track, true: colors.primary }}
                thumbColor="#FFFFFF"
                ios_backgroundColor={colors.track}
                accessibilityLabel="Monthly summary"
              />
            }
          />
          <SettingsRow
            icon="time-outline"
            label="Repayment due reminders"
            subtitle="Prefer a reminder when a lending repayment date has passed"
            accessibilityLabel="Repayment due reminders preference"
            last
            right={
              <Switch
                value={profile.notify_repayment_due}
                onValueChange={(value) => toggleNotification('notify_repayment_due', 'Repayment due reminders', value)}
                disabled={savingKey !== null}
                trackColor={{ false: colors.track, true: colors.primary }}
                thumbColor="#FFFFFF"
                ios_backgroundColor={colors.track}
                accessibilityLabel="Repayment due reminders"
              />
            }
          />
        </Card>
        <AppText variant="caption" color={colors.textMuted} style={styles.sectionNote}>
          Preferences are saved to your account. Turning a reminder off does not affect your transactions, balances or reports.
        </AppText>

        {/* Money and reports */}
        <AppText variant="h3" style={styles.sectionTitle}>
          Money & reports
        </AppText>
        <Card padding={14} style={{ paddingVertical: 4 }}>
          <SettingsRow
            icon="pricetags-outline"
            label="Expense categories"
            subtitle="Rename, recolor or add your own categories"
            onPress={() => router.push('/categories')}
          />
          <SettingsRow
            icon="document-text-outline"
            label="Monthly reports"
            subtitle="Pick any month, see the full summary and export it"
            onPress={() => router.push('/reports')}
          />
          <SettingsRow
            icon="people-outline"
            iconColor="#F97316"
            label="Money lent & received"
            subtitle="Track loans and repayments separately from expenses"
            last
            onPress={() => router.push('/lending')}
          />
        </Card>

        {/* Data export */}
        <AppText variant="h3" style={styles.sectionTitle}>
          Data export
        </AppText>
        <Card padding={16}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <AppText variant="title">All transactions</AppText>
              <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2, lineHeight: 18 }}>
                {expenses.length === 0
                  ? 'No transactions to export yet.'
                  : `${formatNumber(expenses.length)} ${expenses.length === 1 ? 'transaction' : 'transactions'} ready to export. Every currency is included with its own currency column.`}
              </AppText>
            </View>
          </View>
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
          <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 10, lineHeight: 17 }}>
            Exports contain your real records: expense name, amount, original currency, category, date, payment method, notes and timestamps. Currencies are not converted or combined.
          </AppText>
        </Card>

        {/* About */}
        <AppText variant="h3" style={styles.sectionTitle}>
          About
        </AppText>
        <Card padding={16}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <BrandMark size={44} />
            <View style={{ flex: 1 }}>
              <AppText variant="title">My Spents</AppText>
              <AppText variant="caption" color={colors.primary}>
                Track. Understand. Save.
              </AppText>
            </View>
            <AppText variant="caption" color={colors.textMuted}>
              v1.0.0
            </AppText>
          </View>
          <Divider />
          <SettingsRow
            icon="refresh-outline"
            label="Check for updates"
            subtitle={
              appUpdateAvailable
                ? 'New app version with the new logo is ready. Install it once.'
                : 'Download the latest version without reinstalling'
            }
            onPress={() => void handleCheckUpdates()}
            disabled={checkingUpdates}
            right={checkingUpdates ? <ActivityIndicator size="small" color={colors.primary} /> : undefined}
          />
          <Divider />
          <View style={styles.privacyRow}>
            <Ionicons name="shield-checkmark-outline" size={17} color={colors.success} />
            <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1, lineHeight: 18 }}>
              Your records are protected by row-level security in Supabase. Each account can only read and change its own data.
            </AppText>
          </View>
        </Card>

        <AppText variant="caption" color={colors.textMuted} center style={{ marginTop: 18 }}>
          My Spents · Personal expense manager
        </AppText>
      </ScrollView>

      <SelectSheet
        visible={currencySheetOpen}
        onClose={() => setCurrencySheetOpen(false)}
        title="Default currency"
        subtitle="Used for dashboard totals. Existing transactions keep their original currency."
        options={CURRENCY_PICKER_OPTIONS}
        selectedValue={defaultCurrency}
        onSelect={(value) => {
          if (value === defaultCurrency) return;
          void savePreference(
            'default_currency',
            { default_currency: value },
            `Default currency set to ${value}. Existing transactions were not changed.`,
          );
        }}
      />

      <SelectSheet
        visible={themeSheetOpen}
        onClose={() => setThemeSheetOpen(false)}
        title="Choose a theme"
        subtitle="All themes are light with the My Spents purple accent."
        options={themeOptions}
        selectedValue={theme.key}
        onSelect={(value) => {
          if (value === theme.key) return;
          void savePreference(
            'theme',
            { theme_preference: value as ThemeKey },
            `Theme changed to ${THEME_OPTIONS.find((option) => option.key === value)?.name ?? value}.`,
          );
        }}
      />
    </Screen>
  );
}

const stylesStatic = StyleSheet.create({
  valuePill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 9,
  },
});

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: {
      paddingHorizontal: 18,
      paddingTop: 2,
      paddingBottom: 130,
      width: '100%',
      maxWidth: 680,
      alignSelf: 'center',
    },
    profileRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    sectionTitle: {
      marginTop: 20,
      marginBottom: 9,
      marginLeft: 2,
    },
    sectionNote: {
      marginTop: 7,
      marginHorizontal: 4,
      lineHeight: 17,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      minHeight: 62,
      paddingVertical: 10,
    },
    rowIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowRight: {
      alignItems: 'flex-end',
      justifyContent: 'center',
      marginLeft: 2,
    },
    rowDivider: {
      height: StyleSheet.hairlineWidth,
      marginLeft: 49,
    },
    exportRow: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 12,
    },
    privacyRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginTop: 12,
    },
  });
}
