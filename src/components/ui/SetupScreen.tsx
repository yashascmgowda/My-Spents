import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/contexts/ThemeProvider';
import { AppText } from './AppText';
import { BrandMark } from './BrandMark';

/** Shown only before Supabase credentials are added to the environment. */
export function SetupScreen() {
  const { colors } = useTheme();
  const steps = [
    {
      icon: 'cloud-outline' as const,
      title: '1. Create a Supabase project',
      body: 'Go to supabase.com, create a project, then open Project Settings → API to copy the project URL and publishable key.',
    },
    {
      icon: 'key-outline' as const,
      title: '2. Add your keys',
      body: 'Copy .env.example to .env in the project root. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Restart the app.',
    },
    {
      icon: 'server-outline' as const,
      title: '3. Create the tables',
      body: 'Open the Supabase SQL Editor and run supabase/migrations/20261220000000_init_myspents.sql. This creates the tables, triggers and row-level security.',
    },
    {
      icon: 'link-outline' as const,
      title: '4. Allow email links',
      body: 'In Authentication → URL Configuration, add myspents://reset-password and myspents:// for the mobile app.',
    },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.brandRow}>
          <BrandMark size={52} />
          <View>
            <AppText variant="h2">My Spents</AppText>
            <AppText variant="caption" color={colors.primary}>
              Track. Understand. Save.
            </AppText>
          </View>
        </View>

        <AppText variant="h1" style={{ marginTop: 26 }}>
          Connect your Supabase project
        </AppText>
        <AppText variant="body" color={colors.textSecondary} style={{ marginTop: 8, lineHeight: 23 }}>
          The app is installed and ready. It needs your own Supabase URL and key to store accounts and expenses securely.
        </AppText>

        <View style={[styles.note, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder }]}>
          <Ionicons name="shield-checkmark-outline" size={20} color={colors.primary} />
          <AppText variant="small" color={colors.primaryDark} style={{ flex: 1, lineHeight: 19 }}>
            No demo records are added. Once connected, every account starts with an empty dashboard and only sees its own data.
          </AppText>
        </View>

        {steps.map((step) => (
          <View key={step.title} style={[styles.step, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.stepIcon, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name={step.icon} size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="title">{step.title}</AppText>
              <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 4, lineHeight: 20 }}>
                {step.body}
              </AppText>
            </View>
          </View>
        ))}

        <View style={[styles.codeBlock, { backgroundColor: colors.text }]}>
          <AppText variant="caption" color="#C4B5FD">
            .env
          </AppText>
          <AppText variant="small" color="#FFFFFF" style={{ fontFamily: 'monospace', marginTop: 6 }}>
            {'EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co\nEXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...'}
          </AppText>
        </View>

        <AppText variant="caption" color={colors.textMuted} center style={{ marginTop: 6 }}>
          My Spents v1.0.0
        </AppText>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 22,
    paddingVertical: 24,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: 40,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  note: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 18,
    marginBottom: 6,
  },
  step: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    marginTop: 12,
  },
  stepIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeBlock: {
    borderRadius: 16,
    padding: 16,
    marginTop: 16,
  },
});
