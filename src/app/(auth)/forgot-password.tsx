import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeProvider';
import { isValidEmail } from '@/lib/redirects';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FormScreen, ScreenHeader } from '@/components/ui/Screen';
import { Input } from '@/components/ui/Input';
import { FormErrorBanner } from '@/components/ui/FormBits';

export default function ForgotPasswordScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { requestPasswordReset, clearRecoveryState } = useAuth();

  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentEmail, setSentEmail] = useState<string | null>(null);

  const handleSubmit = async () => {
    setFormError(null);
    const clean = email.trim().toLowerCase();
    if (!clean) {
      setError('Email is required.');
      return;
    }
    if (!isValidEmail(clean)) {
      setError('Enter a valid email address.');
      return;
    }
    setError(null);
    if (submitting) return;
    setSubmitting(true);
    clearRecoveryState();
    try {
      await requestPasswordReset(clean);
      setSentEmail(clean);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not send the reset email. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (sentEmail) {
    return (
      <FormScreen edges={['top', 'bottom']}>
        <ScreenHeader title="Forgot password" showBack onBack={() => router.replace('/(auth)/login')} />
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.iconWrap, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="paper-plane-outline" size={30} color={colors.primary} />
          </View>
          <AppText variant="h2" center style={{ marginTop: 16 }}>
            Check your inbox
          </AppText>
          <AppText variant="body" color={colors.textSecondary} center style={{ marginTop: 8, lineHeight: 22 }}>
            If an account exists for{' '}
            <AppText variant="bodyMedium" color={colors.text}>
              {sentEmail}
            </AppText>
            , a password reset link is on its way. Open it on this device to choose a new password.
          </AppText>
          <View style={{ width: '100%', gap: 10, marginTop: 22 }}>
            <Button label="Back to login" onPress={() => router.replace('/(auth)/login')} size="lg" />
            <Button
              label="Use a different email"
              onPress={() => {
                setSentEmail(null);
                setEmail('');
              }}
              variant="outline"
            />
          </View>
          <View style={[styles.tip, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="time-outline" size={15} color={colors.textMuted} />
            <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
              The link expires after a short time. If it does not arrive, check spam or send it again.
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
            Remembered it?
          </AppText>
          <Pressable onPress={() => router.replace('/(auth)/login')} hitSlop={8} accessibilityRole="button">
            <AppText variant="smallMedium" color={colors.primary}>
              Back to login
            </AppText>
          </Pressable>
        </View>
      }
    >
      <ScreenHeader title="Forgot password" showBack onBack={() => router.replace('/(auth)/login')} />
      <View style={{ marginTop: 6 }}>
        <AppText variant="h1">Reset your password</AppText>
        <AppText variant="body" color={colors.textSecondary} style={{ marginTop: 6, lineHeight: 22 }}>
          Enter the email linked to your My Spents account. We will send you a secure link to set a new password.
        </AppText>
      </View>

      <FormErrorBanner message={formError} />

      <Input
        label="Email address"
        required
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          if (error) setError(null);
        }}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        leftIcon="mail-outline"
        error={error}
        returnKeyType="send"
        onSubmitEditing={() => void handleSubmit()}
      />

      <Button label="Send reset link" onPress={() => void handleSubmit()} loading={submitting} disabled={submitting} size="lg" icon="send-outline" />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 4,
  },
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
  tip: {
    flexDirection: 'row',
    gap: 7,
    padding: 12,
    borderRadius: 14,
    marginTop: 18,
    width: '100%',
  },
});
