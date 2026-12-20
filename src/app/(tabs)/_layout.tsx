import React from 'react';
import { Tabs } from 'expo-router';
import { useTheme } from '@/contexts/ThemeProvider';
import { AppTabBar } from '@/components/navigation/AppTabBar';

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      tabBar={() => <AppTabBar />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        animation: 'fade',
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="transactions" options={{ title: 'Transactions' }} />
      <Tabs.Screen name="add" options={{ title: 'Add' }} />
      <Tabs.Screen name="analytics" options={{ title: 'Analytics' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
