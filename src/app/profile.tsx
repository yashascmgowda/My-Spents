import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeProvider';
import { useToast } from '@/contexts/ToastProvider';
import type { ThemeColors } from '@/theme/themes';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormErrorBanner, InfoBanner } from '@/components/ui/FormBits';
import { Input } from '@/components/ui/Input';
import { FormScreen, LoadingView, ScreenHeader } from '@/components/ui/Screen';

export default function ProfileScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const { showToast } = useToast();
  const { profile, user, profileLoading, updateProfile } = useAuth();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [hydrated, setHydrated] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile && !hydrated) {
      setFullName(profile.full_name);
      setHydrated(true);
    }
  }, [profile, hydrated]);

  const email = profile?.email || user?.email || '';
  const initialName = profile?.full_name ?? '';
  const dirty = hydrated && fullName.trim() !== initialName.trim();

  const handleSave = async () => {
    setFormError(null);
    if (saving) return;
    const clean = fullName.trim().replace(/\s+/g, ' ');
    if (!clean) {
      setNameError('Full name is required.');
      return;
    }
    if (clean.length > 120) {
      setNameError('Full name must be 120 characters or less.');
      return;
    }
    setNameError(null);
    setSaving(true);
    try {
      await updateProfile({ full_name: clean });
      setFullName(clean);
      showToast('Profile updated.', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not update your profile. Please try again.';
      setFormError(message);
      showToast(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/settings');
  };

  return (
    <FormScreen
      edges={['top', 'bottom']}
      footer={
        <Button
          label="Save changes"
          icon="checkmark"
          onPress={() => void handleSave()}
          loading={saving}
          disabled={saving || !dirty || !hydrated}
        />
      }
    >
      <ScreenHeader
        title="Edit profile"
        subtitle="Your personal information"
        onBack={leave}
        fallbackRoute="/(tabs)/settings"
      />

      {!hydrated && profileLoading ? (
        <LoadingView message="Loading your profile…" compact />
      ) : (
        <>
          <FormErrorBanner message={formError} />

          <Card style={{ alignItems: 'center', paddingVertical: 22 }}>
            <Avatar name={fullName || initialName} size={76} />
            <AppText variant="h3" center numberOfLines={1} style={{ marginTop: 12 }}>
              {fullName.trim() || initialName || 'Your profile'}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary} center numberOfLines={1} style={{ marginTop: 2 }}>
              {email}
            </AppText>
            {profile?.created_at ? (
              <AppText variant="caption" color={colors.textMuted} center style={{ marginTop: 6 }}>
                Member since {new Date(profile.created_at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
              </AppText>
            ) : null}
          </Card>

          <Input
            label="Full name"
            required
            value={fullName}
            onChangeText={(text) => {
              setFullName(text);
              if (nameError) setNameError(null);
              if (formError) setFormError(null);
            }}
            placeholder="Your full name"
            leftIcon="person-outline"
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            maxLength={120}
            error={nameError}
            hint="This name appears on your dashboard greeting and profile."
            returnKeyType="done"
            onSubmitEditing={() => {
              if (dirty) void handleSave();
            }}
          />

          <Input
            label="Email address"
            value={email}
            editable={false}
            leftIcon="mail-outline"
            hint="Your email is linked to your login. It is shown here for reference and cannot be changed on this screen."
            rightAccessory={<View style={[styles.lockBadge, { backgroundColor: colors.surfaceMuted }]}><AppText variant="caption" color={colors.textMuted}>Login</AppText></View>}
          />

          <InfoBanner
            tone="info"
            message="Changing your name does not change your transactions, lending records or preferences. Everything stays linked to your account."
          />

          <Button
            label="Cancel"
            variant="outline"
            onPress={leave}
            disabled={saving}
          />
        </>
      )}
    </FormScreen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    lockBadge: {
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 9,
    },
  });
}
