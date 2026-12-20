import React from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/contexts/ThemeProvider';

export type TextVariant =
  | 'display'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'title'
  | 'body'
  | 'bodyMedium'
  | 'small'
  | 'smallMedium'
  | 'caption'
  | 'label'
  | 'micro'
  | 'amount'
  | 'amountSmall';

const VARIANT_STYLES: Record<TextVariant, TextStyle> = {
  display: { fontFamily: 'Manrope_800ExtraBold', fontSize: 32, lineHeight: 38, letterSpacing: -0.6 },
  h1: { fontFamily: 'Manrope_800ExtraBold', fontSize: 26, lineHeight: 32, letterSpacing: -0.4 },
  h2: { fontFamily: 'Manrope_700Bold', fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  h3: { fontFamily: 'Manrope_700Bold', fontSize: 17, lineHeight: 23, letterSpacing: -0.1 },
  title: { fontFamily: 'Manrope_600SemiBold', fontSize: 15.5, lineHeight: 22 },
  body: { fontFamily: 'Manrope_400Regular', fontSize: 15, lineHeight: 22 },
  bodyMedium: { fontFamily: 'Manrope_500Medium', fontSize: 15, lineHeight: 22 },
  small: { fontFamily: 'Manrope_400Regular', fontSize: 13, lineHeight: 19 },
  smallMedium: { fontFamily: 'Manrope_600SemiBold', fontSize: 13, lineHeight: 19 },
  caption: { fontFamily: 'Manrope_500Medium', fontSize: 12, lineHeight: 17 },
  label: { fontFamily: 'Manrope_600SemiBold', fontSize: 13, lineHeight: 18, letterSpacing: 0.1 },
  micro: { fontFamily: 'Manrope_700Bold', fontSize: 11, lineHeight: 15, letterSpacing: 0.7, textTransform: 'uppercase' },
  amount: { fontFamily: 'Manrope_800ExtraBold', fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  amountSmall: { fontFamily: 'Manrope_700Bold', fontSize: 16.5, lineHeight: 23, letterSpacing: -0.2 },
};

interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: string;
  center?: boolean;
  children?: React.ReactNode;
}

export function AppText({ variant = 'body', color, center, style, children, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  return (
    <Text
      {...rest}
      style={[
        VARIANT_STYLES[variant],
        { color: color ?? colors.text },
        center ? { textAlign: 'center' } : null,
        style,
      ]}
    >
      {children}
    </Text>
  );
}
