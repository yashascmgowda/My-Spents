import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeProvider';
import { useToast } from '@/contexts/ToastProvider';
import { checkPassword } from '@/lib/redirects';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FormScreen, ScreenHeader } from '@/components/ui/Screen';
import { Input } from '@/components/ui/Input';
import { FormErrorBanner, PasswordToggle } from '@/components/ui/FormBits';

export default function ResetPasswordScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { showToast } = useToast();
  const {
    session,
    recoveryMode,
    recoveryError,
    updatePassword,
    clearRecoveryState,
  } = useAuth();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<{ password?: string; confirmPassword?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const passwordCheck = checkPassword(password);

  const goToForgot = () => {
    clearRecoveryState();
    router.replace('/(auth)/forgot-password');
  };

  const goToLogin = () => {
    clearRecoveryState();
    router.replace('/(auth)/login');
  };

  const goToApp = () => {
    clearRecoveryState();
    router.replace('/(tabs)');
  };

  const validate = () => {
    const next: { password?: string; confirmPassword?: string } = {};
    if (!password) next.password = 'New password is required.';
    else if (!passwordCheck.valid) next.password = passwordCheck.message ?? 'Choose a stronger password.';
    if (!confirmPassword) next.confirmPassword = 'Confirm your new password.';
    else if (confirmPassword !== password) next.confirmPassword = 'Passwords do not match.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    setFormError(null);
    if (!validate() || submitting) return;
    setSubmitting(true);
    try {
      await updatePassword(password);
      showToast('Password updated. You are signed in.', 'success');
      router.replace('/(tabs)');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not update your password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!session) {
    return (
      <FormScreen edges={['top', 'bottom']}>
        <ScreenHeader title="Reset password" showBack onBack={() => router.replace('/(auth)/login')} fallbackRoute="/(auth)/login" />
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.iconWrap, { backgroundColor: recoveryError ? colors.dangerSoft : colors.primarySoft }]}>
            <Ionicons
              name={recoveryError ? 'link-outline' : 'key-outline'}
              size={30}
              color={recoveryError ? colors.danger : colors.primary}
            />
          </View>
          <AppText variant="h2" center style={{ marginTop: 16 }}>
            {recoveryError ? 'This link is not valid' : 'Open your reset link'}
          </AppText>
          <AppText variant="body" color={colors.textSecondary} center style={{ marginTop: 8, lineHeight: 22 }}>
            {recoveryError
              ? recoveryError
              : 'This page needs a valid password reset link. Request a new link, then open the email on this device.'}
          </AppText>
          <View style={{ width: '100%', gap: 10, marginTop: 22 }}>
            <Button label="Request a new link" onPress={goToForgot} size="lg" icon="mail-outline" />
            <Button label="Back to login" onPress={goToLogin} variant="outline" />
          </View>
        </View>
      </FormScreen>
    );
  }

  return (
    <FormScreen
      edges={['top', 'bottom']}
      footer={
        <Button
          label={recoveryMode ? 'Cancel password reset' : 'Cancel'}
          onPress={() => (recoveryMode ? goToApp() : router.back())}
          variant="ghost"
          size="sm"
        />
      }
    >
      <ScreenHeader
        title="Reset password"
        showBack={!recoveryMode}
        onBack={() => router.replace('/(tabs)')}
        fallbackRoute="/(tabs)"
      />
      <View style={{ marginTop: 4 }}>
        <View style={[styles.securePill, { backgroundColor: colors.successSoft }]}>
          <Ionicons name="shield-checkmark-outline" size={14} color={colors.success} />
          <AppText variant="caption" color={colors.success}>
            {recoveryMode ? 'Secure reset link verified' : 'Signed in account'}
          </AppText>
        </View>
        <AppText variant="h1" style={{ marginTop: 12 }}>
          Choose a new password
        </AppText>
        <AppText variant="body" color={colors.textSecondary} style={{ marginTop: 6, lineHeight: 22 }}>
          Pick a password you have not used before. You will stay logged in after saving.
        </AppText>
      </View>

      <FormErrorBanner message={formError ?? recoveryError} />

      <View>
        <Input
          label="New password"
          required
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            if (errors.password) setErrors((c) => ({ ...c, password: undefined }));
          }}
          placeholder="At least 8 characters"
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          leftIcon="lock-closed-outline"
          error={errors.password}
          rightAccessory={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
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
          if (errors.confirmPassword) setErrors((c) => ({ ...c, confirmPassword: undefined }));
        }}
        placeholder="Re-enter your new password"
        secureTextEntry={!showConfirm}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
        leftIcon="shield-checkmark-outline"
        error={errors.confirmPassword}
        returnKeyType="done"
        onSubmitEditing={() => void handleSubmit()}
        rightAccessory={<PasswordToggle visible={showConfirm} onToggle={() => setShowConfirm((v) => !v)} />}
      />

      <Button
        label="Update password"
        onPress={() => void handleSubmit()}
        loading={submitting}
        disabled={submitting}
        size="lg"
        icon="checkmark-circle-outline"
      />
    </FormScreen>
  );
}

function Rule({ ok, label }: { ok: boolean; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.rule}>
      <Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={14} color={ok ? colors.success : colors.textMuted} />
      <AppText variant="caption" color={ok ? colors.success : colors.textMuted}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 12,
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  iconWrap: {
    width: 68,
    height: 68,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  securePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  rules: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 8,
    marginLeft: 2,
  },
  rule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
