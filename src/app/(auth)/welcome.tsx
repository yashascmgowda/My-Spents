import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '@/contexts/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { IconBadge } from '@/components/ui/IconBadge';
import { hexToRgba } from '@/lib/color';

const FEATURES: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; body: string; color: string }[] = [
  {
    icon: 'flash-outline',
    title: 'Record in seconds',
    body: 'Add an expense with category, payment method and notes in one quick form.',
    color: '#F97316',
  },
  {
    icon: 'pie-chart-outline',
    title: 'See the full picture',
    body: 'Charts, monthly reports and clear insights built only from your own records.',
    color: '#6D28D9',
  },
  {
    icon: 'hand-left-outline',
    title: 'Lend with clarity',
    body: 'Track money you lend and every repayment, separate from your expenses.',
    color: '#0D9488',
  },
];

export default function WelcomeScreen() {
  const { colors } = useTheme();
  const router = useRouter();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View pointerEvents="none" style={[styles.blobTop, { backgroundColor: hexToRgba(colors.primary, 0.09) }]} />
      <View pointerEvents="none" style={[styles.blobBottom, { backgroundColor: hexToRgba(colors.secondary, 0.07) }]} />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.brandRow}>
          <BrandMark size={44} />
          <View style={{ flex: 1 }}>
            <AppText variant="h2">My Spents</AppText>
            <AppText variant="caption" color={colors.primary}>
              Track. Understand. Save.
            </AppText>
          </View>
        </View>

        <View style={styles.heroText}>
          <View style={[styles.pill, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder }]}>
            <Ionicons name="sparkles" size={13} color={colors.primary} />
            <AppText variant="caption" color={colors.primaryDark}>
              Personal finance, made simple
            </AppText>
          </View>
          <AppText variant="display" style={{ marginTop: 14 }}>
            Every expense,{'\n'}clearly understood.
          </AppText>
          <AppText variant="body" color={colors.textSecondary} style={{ marginTop: 10, lineHeight: 23 }}>
            A calm, private place to record daily spending, read your money habits and keep track of what friends owe you.
          </AppText>
        </View>

        <LinearGradient
          colors={[colors.primary, colors.secondary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroCard, { shadowColor: colors.primary }]}
        >
          <View pointerEvents="none" style={styles.heroCircleOne} />
          <View pointerEvents="none" style={styles.heroCircleTwo} />
          <View style={styles.heroTopRow}>
            <View style={styles.heroIcon}>
              <Ionicons name="wallet-outline" size={22} color="#FFFFFF" />
            </View>
            <AppText variant="label" color="rgba(255,255,255,0.82)">
              MY SPENTS
            </AppText>
          </View>
          <AppText variant="h2" color="#FFFFFF" style={{ marginTop: 16 }}>
            Track. Understand. Save.
          </AppText>
          <View style={styles.heroPills}>
            {['Daily expenses', 'Smart insights', 'Loans & repayments'].map((label) => (
              <View key={label} style={styles.heroPill}>
                <AppText variant="caption" color="#FFFFFF">
                  {label}
                </AppText>
              </View>
            ))}
          </View>
        </LinearGradient>

        <View style={styles.features}>
          {FEATURES.map((feature) => (
            <View key={feature.title} style={[styles.featureRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <IconBadge icon={feature.icon} color={feature.color} size={42} iconSize={20} />
              <View style={{ flex: 1 }}>
                <AppText variant="title">{feature.title}</AppText>
                <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 2, lineHeight: 19 }}>
                  {feature.body}
                </AppText>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.actions}>
          <Button label="Create free account" onPress={() => router.push('/(auth)/register')} size="lg" icon="arrow-forward" iconPosition="right" />
          <Button label="I already have an account" onPress={() => router.push('/(auth)/login')} variant="outline" size="lg" />
        </View>

        <View style={styles.privacyRow}>
          <Ionicons name="shield-checkmark-outline" size={15} color={colors.success} />
          <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
            Private by design. Only you can see your records.
          </AppText>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  blobTop: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    top: -120,
    right: -90,
  },
  blobBottom: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    bottom: 40,
    left: -120,
  },
  content: {
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 28,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    flexGrow: 1,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroText: {
    marginTop: 28,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  heroCard: {
    marginTop: 22,
    borderRadius: 24,
    padding: 20,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 20,
    elevation: 5,
  },
  heroCircleOne: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(255,255,255,0.09)',
    top: -70,
    right: -50,
  },
  heroCircleTwo: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.07)',
    bottom: -50,
    left: -30,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heroIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 14,
  },
  heroPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  features: {
    marginTop: 18,
    gap: 10,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 18,
    borderWidth: 1,
  },
  actions: {
    marginTop: 22,
    gap: 10,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 16,
  },
});
