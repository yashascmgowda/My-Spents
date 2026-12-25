import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeProvider';
import { useToast } from '@/contexts/ToastProvider';
import { checkPassword, isValidEmail } from '@/lib/redirects';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FormScreen, ScreenHeader } from '@/components/ui/Screen';
import { Input } from '@/components/ui/Input';
import { BrandMark } from '@/components/ui/BrandMark';
import { FormErrorBanner, PasswordToggle } from '@/components/ui/FormBits';

export default function RegisterScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { signUp, signInWithGoogle, resendConfirmation } = useAuth();
  const { showToast } = useToast();

  const [googleLoading, setGoogleLoading] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const passwordCheck = checkPassword(password);

  const validate = () => {
    const next: Record<string, string | undefined> = {};
    if (!fullName.trim()) next.fullName = 'Full name is required.';
    else if (fullName.trim().length > 120) next.fullName = 'Full name must be 120 characters or less.';
    if (!email.trim()) next.email = 'Email is required.';
    else if (!isValidEmail(email)) next.email = 'Enter a valid email address.';
    if (!password) next.password = 'Password is required.';
    else if (!passwordCheck.valid) next.password = passwordCheck.message ?? 'Choose a stronger password.';
    if (!confirmPassword) next.confirmPassword = 'Confirm your password.';
    else if (confirmPassword !== password) next.confirmPassword = 'Passwords do not match.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleGoogle = async () => {
    setFormError(null);
    if (googleLoading || submitting) return;
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not start Google sign up. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async () => {
    setFormError(null);
    if (!validate() || submitting) return;
    setSubmitting(true);
    try {
      const result = await signUp(fullName, email, password);
      if (result.needsEmailConfirmation) {
        setSentEmail(email.trim().toLowerCase());
      }
      // With email confirmation off, Supabase returns a session and the guard opens the dashboard.
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not create your account. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!sentEmail || resending) return;
    setResending(true);
    try {
      await resendConfirmation(sentEmail);
      showToast('Confirmation email sent again.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not resend the email.', 'error');
    } finally {
      setResending(false);
    }
  };

  if (sentEmail) {
    return (
      <FormScreen edges={['top', 'bottom']}>
        <ScreenHeader
          title="Create account"
          showBack
          onBack={() => {
            setSentEmail(null);
            router.replace('/(auth)/login');
          }}
        />
        <View style={[styles.successCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.mailIcon, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="mail-unread-outline" size={30} color={colors.primary} />
          </View>
          <AppText variant="h2" center style={{ marginTop: 16 }}>
            Check your inbox
          </AppText>
          <AppText variant="body" color={colors.textSecondary} center style={{ marginTop: 8, lineHeight: 22 }}>
            We sent a confirmation link to{' '}
            <AppText variant="bodyMedium" color={colors.text}>
              {sentEmail}
            </AppText>
            . Open the link on this device to activate your account, then log in.
          </AppText>
          <View style={{ width: '100%', gap: 10, marginTop: 22 }}>
            <Button label="Go to login" onPress={() => router.replace('/(auth)/login')} size="lg" />
            <Button
              label="Resend confirmation email"
              onPress={() => void handleResend()}
              variant="outline"
              loading={resending}
              disabled={resending}
              icon="mail-outline"
            />
          </View>
          <View style={[styles.tip, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="information-circle-outline" size={15} color={colors.textMuted} />
            <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
              Cannot find it? Check spam or promotions. The link can take a minute to arrive.
            </AppText>
          </View>
        </View>
      </FormScreen>
    );
  }

  return (
    <FormScreen
      footer={
        <View style={styles.footerRow}>
          <AppText variant="small" color={colors.textSecondary}>
            Already have an account?
          </AppText>
          <Pressable onPress={() => router.replace('/(auth)/login')} hitSlop={8} accessibilityRole="button">
            <AppText variant="smallMedium" color={colors.primary}>
              Log in
            </AppText>
          </Pressable>
        </View>
      }
    >
      <ScreenHeader title="Create account" showBack onBack={() => router.replace('/(auth)/welcome')} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 }}>
        <BrandMark size={46} />
        <View style={{ flex: 1 }}>
          <AppText variant="h1">Start fresh</AppText>
          <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 2 }}>
            A new account starts empty. No sample data, ever.
          </AppText>
        </View>
      </View>

      <FormErrorBanner message={formError} />

      <Button
        label="Continue with Google"
        onPress={() => void handleGoogle()}
        variant="outline"
        size="lg"
        icon="logo-google"
        loading={googleLoading}
        disabled={googleLoading || submitting}
      />

      <View style={styles.dividerRow}>
        <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
        <AppText variant="caption" color={colors.textMuted}>
          or create with email
        </AppText>
        <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
      </View>

      <Input
        label="Full name"
        required
        value={fullName}
        onChangeText={(text) => {
          setFullName(text);
          if (errors.fullName) setErrors((c) => ({ ...c, fullName: undefined }));
        }}
        placeholder="e.g. Ananya Sharma"
        leftIcon="person-outline"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        error={errors.fullName}
      />

      <Input
        label="Email address"
        required
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          if (errors.email) setErrors((c) => ({ ...c, email: undefined }));
        }}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        leftIcon="mail-outline"
        error={errors.email}
      />

      <View>
        <Input
          label="Password"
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
          <PasswordRule ok={passwordCheck.checks.length} label="8+ characters" />
          <PasswordRule ok={passwordCheck.checks.letter} label="One letter" />
          <PasswordRule ok={passwordCheck.checks.number} label="One number" />
        </View>
      </View>

      <Input
        label="Confirm password"
        required
        value={confirmPassword}
        onChangeText={(text) => {
          setConfirmPassword(text);
          if (errors.confirmPassword) setErrors((c) => ({ ...c, confirmPassword: undefined }));
        }}
        placeholder="Re-enter your password"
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
        label="Create my account"
        onPress={() => void handleSubmit()}
        loading={submitting}
        disabled={submitting || googleLoading}
        size="lg"
        icon="checkmark-circle-outline"
      />

      <AppText variant="caption" color={colors.textMuted} center style={{ lineHeight: 17 }}>
        By creating an account you agree to keep your login details private. My Spents stores your records only for your account.
      </AppText>
    </FormScreen>
  );
}

function PasswordRule({ ok, label }: { ok: boolean; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.rule}>
      <Ionicons
        name={ok ? 'checkmark-circle' : 'ellipse-outline'}
        size={14}
        color={ok ? colors.success : colors.textMuted}
      />
      <AppText variant="caption" color={ok ? colors.success : colors.textMuted}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 4,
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
  successCard: {
    marginTop: 12,
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  mailIcon: {
    width: 68,
    height: 68,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tip: {
    flexDirection: 'row',
    gap: 7,
    padding: 12,
    borderRadius: 14,
    marginTop: 18,
    width: '100%',
  },
});
