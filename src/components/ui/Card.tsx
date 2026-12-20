import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/contexts/ThemeProvider';

interface CardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  variant?: 'default' | 'flat' | 'outline' | 'muted';
  padding?: number;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export function Card({
  children,
  style,
  onPress,
  variant = 'default',
  padding = 18,
  accessibilityLabel,
  accessibilityHint,
}: CardProps) {
  const { colors } = useTheme();

  const base: ViewStyle = {
    padding,
    borderRadius: 22,
    backgroundColor: variant === 'muted' ? colors.surfaceMuted : colors.surface,
    borderWidth: 1,
    borderColor: variant === 'outline' ? colors.border : 'rgba(109, 40, 217, 0.06)',
    ...(variant === 'default'
      ? {
          shadowColor: colors.shadow,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.06,
          shadowRadius: 16,
          elevation: 2,
        }
      : null),
  };

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        style={({ pressed }) => [base, style, pressed ? { opacity: 0.85 } : null]}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={[base, style]}>{children}</View>;
}

export const cardShadow = StyleSheet.create({
  subtle: {
    shadowColor: '#2E1065',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 1,
  },
});
