import React, { forwardRef, useState, type ReactNode } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeProvider';
import { AppText } from './AppText';

export interface InputProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string | null;
  hint?: string;
  leftIcon?: React.ComponentProps<typeof Ionicons>['name'];
  leftPrefix?: string;
  rightAccessory?: ReactNode;
  required?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: TextInputProps['style'];
}

export const Input = forwardRef<TextInputInstance, InputProps>(function Input(
  {
    label,
    error,
    hint,
    leftIcon,
    leftPrefix,
    rightAccessory,
    required = false,
    containerStyle,
    inputStyle,
    multiline,
    onFocus,
    onBlur,
    editable = true,
    ...rest
  },
  ref,
) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <AppText variant="label" color={colors.text} style={styles.label}>
          {label}
          {required ? <AppText variant="label" color={colors.danger}> *</AppText> : null}
        </AppText>
      ) : null}

      <View
        style={[
          styles.field,
          {
            backgroundColor: editable ? colors.inputBg : colors.surfaceMuted,
            borderColor: error ? colors.danger : focused ? colors.primary : colors.border,
            borderWidth: focused || error ? 1.6 : 1,
            alignItems: multiline ? 'flex-start' : 'center',
            opacity: editable ? 1 : 0.75,
          },
        ]}
      >
        {leftIcon ? (
          <Ionicons name={leftIcon} size={19} color={focused ? colors.primary : colors.textMuted} style={styles.leftIcon} />
        ) : null}
        {leftPrefix ? (
          <AppText variant="amountSmall" color={colors.textSecondary} style={styles.prefix}>
            {leftPrefix}
          </AppText>
        ) : null}
        <TextInput
          {...rest}
          ref={ref}
          editable={editable}
          multiline={multiline}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.primary}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            styles.input,
            {
              color: colors.text,
              paddingTop: multiline ? 12 : 0,
              minHeight: multiline ? 96 : undefined,
              textAlignVertical: multiline ? 'top' : 'center',
            },
            inputStyle,
          ]}
        />
        {rightAccessory ? <View style={styles.right}>{rightAccessory}</View> : null}
      </View>

      {error ? (
        <View style={styles.helperRow}>
          <Ionicons name="alert-circle-outline" size={14} color={colors.danger} />
          <AppText variant="caption" color={colors.danger} style={styles.helperText}>
            {error}
          </AppText>
        </View>
      ) : hint ? (
        <AppText variant="caption" color={colors.textMuted} style={styles.hint}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: 7,
  },
  label: {
    marginLeft: 2,
  },
  field: {
    flexDirection: 'row',
    borderRadius: 15,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  leftIcon: {
    marginRight: 9,
  },
  prefix: {
    marginRight: 6,
  },
  input: {
    flex: 1,
    fontFamily: 'Manrope_500Medium',
    fontSize: 15.5,
    paddingVertical: 12,
  },
  right: {
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 2,
  },
  helperText: {
    flex: 1,
  },
  hint: {
    marginLeft: 2,
  },
});
