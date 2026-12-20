import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeProvider';
import { AppText } from './AppText';
import { Button } from './Button';
import { IconBadge } from './IconBadge';

interface EmptyStateProps {
  icon?: string;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}

export function EmptyState({
  icon = 'sparkles-outline',
  title,
  message,
  actionLabel,
  onAction,
  compact = false,
}: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.root, compact ? { paddingVertical: 18 } : { paddingVertical: 30 }]}>
      <IconBadge icon={icon} color={colors.primary} size={compact ? 50 : 62} iconSize={compact ? 24 : 28} />
      <AppText variant={compact ? 'title' : 'h3'} center style={{ marginTop: 12 }}>
        {title}
      </AppText>
      <AppText
        variant="small"
        color={colors.textSecondary}
        center
        style={{ marginTop: 5, maxWidth: 300, lineHeight: 19 }}
      >
        {message}
      </AppText>
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          onPress={onAction}
          size="sm"
          icon="add"
          fullWidth={false}
          style={{ marginTop: 14 }}
        />
      ) : null}
    </View>
  );
}

export function EmptyStateIcon({ icon, color }: { icon: React.ComponentProps<typeof Ionicons>['name']; color?: string }) {
  const { colors } = useTheme();
  return <Ionicons name={icon} size={20} color={color ?? colors.primary} />;
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
});
