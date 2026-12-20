import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeProvider';
import { useToast } from '@/contexts/ToastProvider';
import { checkPassword } from '@/lib/redirects';
import type { ThemeColors } from '@/theme/themes';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormErrorBanner, InfoBanner, PasswordToggle } from '@/components/ui/FormBits';
import { Input } from '@/components/ui/Input';
import { FormScreen, ScreenHeader } from '@/components/ui/Screen';

interface Errors {
  current?: string;
  next?: string;
  confirm?: string;
}

export default function ChangePasswordScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const { showToast } = useToast();
  const { user, profile, signIn, updatePassword } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const passwordCheck = checkPassword(newPassword);

  const clearError = (key: keyof Errors) => {
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
    if (formError) setFormError(null);
  };

  const leave = () => {
    if (submitting) return;
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/settings');
  };

  const handleSubmit = async () => {
    setFormError(null);
    if (submitting) return;
    const next: Errors = {};
    if (!currentPassword) next.current = 'Enter your current password.';
    if (!newPassword) next.next = 'Enter a new password.';
    else if (!passwordCheck.valid) next.next = passwordCheck.message ?? 'Choose a stronger password.';
    else if (newPassword === currentPassword) next.next = 'New password must be different from your current password.';
    if (!confirmPassword) next.confirm = 'Confirm your new password.';
    else if (confirmPassword !== newPassword) next.confirm = 'Passwords do not match.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    const email = user?.email || profile?.email || '';
    if (!email) {
      setFormError('Your account email could not be found. Log out and log in again.');
      return;
    }

    setSubmitting(true);
    try {
      // Verify the current password first, then save the new one.
      try {
        await signIn(email, currentPassword);
      } catch (reauthError) {
        const message = reauthError instanceof Error ? reauthError.message : 'Could not verify your current password.';
        if (message.toLowerCase().includes('email or password')) {
          setErrors((c) => ({ ...c, current: 'Current password is not correct.' }));
          return;
        }
        setFormError(message);
        return;
      }
      await updatePassword(newPassword);
      showToast('Password changed. Use it next time you log in.', 'success');
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/settings');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not change your password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormScreen
      edges={['top', 'bottom']}
      footer={
        <Button
          label="Update password"
          icon="checkmark-circle-outline"
          onPress={() => void handleSubmit()}
          loading={submitting}
          disabled={submitting}
        />
      }
    >
      <ScreenHeader
        title="Change password"
        subtitle="Keep your account secure"
        onBack={leave}
        fallbackRoute="/(tabs)/settings"
      />

      <AppText variant="body" color={colors.textSecondary} style={{ lineHeight: 22 }}>
        Enter your current password to confirm it is you, then choose a new password.
      </AppText>

      <FormErrorBanner message={formError} />

      <Input
        label="Current password"
        required
        value={currentPassword}
        onChangeText={(text) => {
          setCurrentPassword(text);
          clearError('current');
        }}
        placeholder="Enter your current password"
        secureTextEntry={!showCurrent}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        leftIcon="lock-closed-outline"
        error={errors.current}
        rightAccessory={<PasswordToggle visible={showCurrent} onToggle={() => setShowCurrent((v) => !v)} />}
      />

      <View>
        <Input
          label="New password"
          required
          value={newPassword}
          onChangeText={(text) => {
            setNewPassword(text);
            clearError('next');
          }}
          placeholder="At least 8 characters"
          secureTextEntry={!showNew}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          leftIcon="key-outline"
          error={errors.next}
          rightAccessory={<PasswordToggle visible={showNew} onToggle={() => setShowNew((v) => !v)} />}
        />
        <View style={styles.rules}>
          <Rule ok={passwordCheck.checks.length} label="8+ characters" />
          <Rule ok={passwordCheck.checks.letter} label="One letter" />
          <Rule ok={passwordCheck.checks.number} label="One number" />
        </View>
      </View>

      <Input
        label="Confirm new password"
        required
        value={confirmPassword}
        onChangeText={(text) => {
          setConfirmPassword(text);
          clearError('confirm');
        }}
        placeholder="Re-enter your new password"
        secureTextEntry={!showConfirm}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
        leftIcon="shield-checkmark-outline"
        error={errors.confirm}
        returnKeyType="done"
        onSubmitEditing={() => void handleSubmit()}
        rightAccessory={<PasswordToggle visible={showConfirm} onToggle={() => setShowConfirm((v) => !v)} />}
      />

      <Card variant="muted" padding={14}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
          <AppText variant="label" style={{ flex: 1 }}>
            Password tips
          </AppText>
        </View>
        <AppText variant="small" color={colors.textSecondary} style={{ lineHeight: 20 }}>
          Use at least 8 characters with a mix of letters and numbers. Do not reuse a password from another app. You stay logged in on this device after changing it.
        </AppText>
      </Card>

      <InfoBanner
        tone="info"
        message="Forgot your current password? Log out, then use “Forgot password?” on the login screen to reset it by email."
      />

      <Pressable
        onPress={leave}
        accessibilityRole="button"
        hitSlop={6}
        style={({ pressed }) => [{ alignSelf: 'center', paddingVertical: 4, opacity: pressed ? 0.6 : 1 }]}
      >
        <AppText variant="smallMedium" color={colors.primary}>
          Cancel
        </AppText>
      </Pressable>
    </FormScreen>
  );
}

function Rule({ ok, label }: { ok: boolean; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={stylesStatic.rule}>
      <Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={14} color={ok ? colors.success : colors.textMuted} />
      <AppText variant="caption" color={ok ? colors.success : colors.textMuted}>
        {label}
      </AppText>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    rules: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 14,
      marginTop: 8,
      marginLeft: 2,
    },
  });
}

const stylesStatic = StyleSheet.create({
  rule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
