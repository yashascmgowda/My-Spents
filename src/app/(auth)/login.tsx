import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type TextInputInstance } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeProvider';
import { isValidEmail } from '@/lib/redirects';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FormScreen, ScreenHeader } from '@/components/ui/Screen';
import { Input } from '@/components/ui/Input';
import { FormErrorBanner, PasswordToggle } from '@/components/ui/FormBits';

export default function LoginScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { signIn, signInWithGoogle } = useAuth();
  const passwordRef = useRef<TextInputInstance>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const validate = () => {
    const next: { email?: string; password?: string } = {};
    if (!email.trim()) next.email = 'Email is required.';
    else if (!isValidEmail(email)) next.email = 'Enter a valid email address.';
    if (!password) next.password = 'Password is required.';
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
      setFormError(error instanceof Error ? error.message : 'Could not start Google login. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async () => {
    setFormError(null);
    if (!validate() || submitting) return;
    setSubmitting(true);
    try {
      await signIn(email, password);
      // The auth guard sends a signed-in user to the dashboard.
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not log you in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormScreen
      footer={
        <View style={styles.footerRow}>
          <AppText variant="small" color={colors.textSecondary}>
            New to My Spents?
          </AppText>
          <Pressable onPress={() => router.replace('/(auth)/register')} hitSlop={8} accessibilityRole="button">
            <AppText variant="smallMedium" color={colors.primary}>
              Create account
            </AppText>
          </Pressable>
        </View>
      }
    >
      <ScreenHeader title="Log in" showBack onBack={() => router.replace('/(auth)/welcome')} />

      <View style={{ marginTop: 6 }}>
        <AppText variant="h1">Welcome back</AppText>
        <AppText variant="body" color={colors.textSecondary} style={{ marginTop: 6, lineHeight: 22 }}>
          Log in to see your spending, insights and lending records.
        </AppText>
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
          or log in with email
        </AppText>
        <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
      </View>

      <Input
        label="Email address"
        required
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          if (errors.email) setErrors((current) => ({ ...current, email: undefined }));
        }}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        leftIcon="mail-outline"
        error={errors.email}
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />

      <Input
        ref={passwordRef}
        label="Password"
        required
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          if (errors.password) setErrors((current) => ({ ...current, password: undefined }));
        }}
        placeholder="Enter your password"
        secureTextEntry={!showPassword}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        leftIcon="lock-closed-outline"
        error={errors.password}
        returnKeyType="done"
        onSubmitEditing={() => void handleSubmit()}
        rightAccessory={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
      />

      <Pressable
        onPress={() => router.push('/(auth)/forgot-password')}
        accessibilityRole="button"
        hitSlop={8}
        style={({ pressed }) => [styles.forgot, { opacity: pressed ? 0.6 : 1 }]}
      >
        <AppText variant="smallMedium" color={colors.primary}>
          Forgot password?
        </AppText>
      </Pressable>

      <Button
        label="Log in"
        onPress={() => void handleSubmit()}
        loading={submitting}
        disabled={submitting || googleLoading}
        size="lg"
        icon="log-in-outline"
      />

      <View style={[styles.secureNote, { backgroundColor: colors.surfaceMuted }]}>
        <Ionicons name="lock-closed-outline" size={14} color={colors.textMuted} />
        <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
          Your session is stored securely on this device.
        </AppText>
      </View>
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
  forgot: {
    alignSelf: 'flex-end',
    paddingVertical: 2,
    marginTop: -4,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  secureNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 11,
    borderRadius: 13,
  },
});
