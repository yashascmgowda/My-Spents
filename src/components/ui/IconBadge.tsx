import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hexToRgba, isHexColor } from '@/lib/color';
import { useTheme } from '@/contexts/ThemeProvider';
import { AppText } from './AppText';
import { getCategoryMeta } from '@/lib/categories';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

function safeIcon(icon: string): IoniconName {
  const glyphs = Ionicons.glyphMap as Record<string, unknown>;
  return icon && icon in glyphs ? (icon as IoniconName) : 'pricetag-outline';
}

interface IconBadgeProps {
  icon: string;
  color?: string;
  size?: number;
  iconSize?: number;
  variant?: 'soft' | 'solid';
  style?: StyleProp<ViewStyle>;
  badgeText?: string;
}

export function IconBadge({
  icon,
  color,
  size = 42,
  iconSize,
  variant = 'soft',
  style,
  badgeText,
}: IconBadgeProps) {
  const { colors } = useTheme();
  const baseColor = color && isHexColor(color) ? color : colors.primary;
  const backgroundColor = variant === 'solid' ? baseColor : hexToRgba(baseColor, 0.13);
  const contentColor = variant === 'solid' ? '#FFFFFF' : baseColor;

  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size * 0.32,
          backgroundColor,
        },
        style,
      ]}
    >
      {badgeText ? (
        <AppText variant="label" color={contentColor} style={{ fontSize: size * 0.34 }}>
          {badgeText}
        </AppText>
      ) : (
        <Ionicons name={safeIcon(icon)} size={iconSize ?? Math.round(size * 0.5)} color={contentColor} />
      )}
    </View>
  );
}

interface CategoryIconProps {
  category: string;
  icon?: string;
  color?: string;
  categories?: { name: string; icon: string; color: string }[] | null;
  size?: number;
  iconSize?: number;
  style?: StyleProp<ViewStyle>;
}

export function CategoryIcon({ category, icon, color, categories, size = 44, iconSize, style }: CategoryIconProps) {
  const meta = getCategoryMeta(category, categories);
  return (
    <IconBadge
      icon={icon ?? meta.icon}
      color={color ?? meta.color}
      size={size}
      iconSize={iconSize}
      style={style}
    />
  );
}

export { safeIcon };

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
