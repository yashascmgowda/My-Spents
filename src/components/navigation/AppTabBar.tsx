import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/contexts/ThemeProvider';
import { AppText } from '@/components/ui/AppText';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

interface TabItem {
  key: string;
  label: string;
  route: string;
  icon: IoniconName;
  activeIcon: IoniconName;
  center?: boolean;
}

const TABS: TabItem[] = [
  { key: 'home', label: 'Home', route: '/', icon: 'home-outline', activeIcon: 'home' },
  { key: 'transactions', label: 'Transactions', route: '/transactions', icon: 'receipt-outline', activeIcon: 'receipt' },
  { key: 'add', label: 'Add', route: '/expense-form', icon: 'add', activeIcon: 'add', center: true },
  { key: 'friends', label: 'Friends', route: '/lending', icon: 'people-outline', activeIcon: 'people' },
  { key: 'analytics', label: 'Analytics', route: '/analytics', icon: 'stats-chart-outline', activeIcon: 'stats-chart' },
  { key: 'settings', label: 'Settings', route: '/settings', icon: 'person-circle-outline', activeIcon: 'person-circle' },
];

export function AppTabBar() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();

  const isActive = (tab: TabItem) => {
    if (tab.center) return pathname === '/expense-form';
    if (tab.route === '/') return pathname === '/' || pathname === '/index' || pathname === '/(tabs)';
    return pathname === tab.route || pathname.startsWith(`${tab.route}/`);
  };

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 8),
          shadowColor: colors.shadow,
        },
      ]}
    >
      {TABS.map((tab) => {
        const active = isActive(tab);
        if (tab.center) {
          return (
            <View key={tab.key} style={styles.tabSlot}>
              <Pressable
                onPress={() => {
                  if (active) {
                    if (router.canGoBack()) router.back();
                    else router.replace('/(tabs)');
                  } else {
                    router.push('/expense-form');
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel="Add expense"
                accessibilityHint="Opens the new expense form"
                style={({ pressed }) => [styles.centerButtonWrap, { opacity: pressed ? 0.86 : 1 }]}
              >
                <LinearGradient
                  colors={[colors.primary, colors.secondary]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[styles.centerButton, { shadowColor: colors.primary }]}
                >
                  <Ionicons name={active ? 'close' : 'add'} size={30} color="#FFFFFF" />
                </LinearGradient>
                <AppText variant="caption" color={colors.primary} style={styles.centerLabel}>
                  Add
                </AppText>
              </Pressable>
            </View>
          );
        }
        return (
          <Pressable
            key={tab.key}
            onPress={() => router.navigate(tab.route as never)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            style={({ pressed }) => [styles.tabSlot, { opacity: pressed ? 0.6 : 1 }]}
          >
            <View style={styles.tabInner}>
              <View
                style={[
                  styles.iconWrap,
                  active ? { backgroundColor: colors.primarySoft } : null,
                ]}
              >
                <Ionicons
                  name={active ? tab.activeIcon : tab.icon}
                  size={21}
                  color={active ? colors.primary : colors.textSecondary}
                />
              </View>
              <AppText
                variant="caption"
                color={active ? colors.primary : colors.textSecondary}
                numberOfLines={1}
                style={[styles.tabLabel, active ? { fontFamily: 'Manrope_700Bold' } : null]}
              >
                {tab.label}
              </AppText>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    paddingHorizontal: 4,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 10,
    zIndex: 20,
  },
  tabSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    minHeight: 54,
  },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
    minHeight: 52,
    paddingHorizontal: 0,
    width: '100%',
  },
  iconWrap: {
    width: 38,
    height: 28,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 10,
    lineHeight: 14,
    marginTop: 2,
  },
  centerButtonWrap: {
    alignItems: 'center',
    marginTop: -26,
    paddingBottom: 0,
    minWidth: 56,
  },
  centerButton: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: 4,
    borderColor: '#FFFFFF',
  },
  centerLabel: {
    marginTop: 3,
    fontFamily: 'Manrope_700Bold',
    fontSize: 10,
    lineHeight: 14,
  },
});
