import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/contexts/ThemeProvider';
import { AppText } from './AppText';
import { IconBadge } from './IconBadge';
import { Input } from './Input';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export interface SelectOption {
  value: string;
  label: string;
  subtitle?: string;
  icon?: IoniconName;
  color?: string;
  badge?: string;
}

interface SelectSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  options: SelectOption[];
  selectedValue?: string | null;
  onSelect: (value: string) => void;
  searchable?: boolean;
  emptyMessage?: string;
}

export function SelectSheet({
  visible,
  onClose,
  title,
  subtitle,
  options,
  selectedValue,
  onSelect,
  searchable,
  emptyMessage = 'No options found.',
}: SelectSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const shouldSearch = searchable ?? options.length > 8;

  useEffect(() => {
    if (visible) setQuery('');
  }, [visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(q) ||
        (option.subtitle ?? '').toLowerCase().includes(q) ||
        option.value.toLowerCase().includes(q),
    );
  }, [options, query]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { backgroundColor: colors.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close options" />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              paddingBottom: Math.max(insets.bottom, 16),
              shadowColor: colors.shadow,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={styles.header}>
            <View style={styles.headerText}>
              <AppText variant="h3">{title}</AppText>
              {subtitle ? (
                <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 3 }}>
                  {subtitle}
                </AppText>
              ) : null}
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={8}
              style={({ pressed }) => [
                styles.closeButton,
                { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          {shouldSearch ? (
            <View style={styles.searchWrap}>
              <Input
                value={query}
                onChangeText={setQuery}
                placeholder="Search"
                leftIcon="search-outline"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                containerStyle={{ gap: 0 }}
              />
            </View>
          ) : null}

          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {filtered.length === 0 ? (
              <AppText variant="small" color={colors.textSecondary} center style={{ paddingVertical: 24 }}>
                {emptyMessage}
              </AppText>
            ) : (
              filtered.map((option) => {
                const selected = option.value === selectedValue;
                return (
                  <Pressable
                    key={option.value}
                    onPress={() => {
                      onSelect(option.value);
                      onClose();
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={option.label}
                    style={({ pressed }) => [
                      styles.option,
                      {
                        backgroundColor: selected ? colors.primarySoft : pressed ? colors.surfaceMuted : 'transparent',
                      },
                    ]}
                  >
                    {option.icon || option.badge || option.color ? (
                      <IconBadge
                        icon={option.icon ?? 'pricetag-outline'}
                        badgeText={!option.icon ? option.badge : undefined}
                        color={option.color ?? colors.primary}
                        size={36}
                        iconSize={18}
                      />
                    ) : null}
                    <View style={styles.optionText}>
                      <AppText variant={selected ? 'title' : 'bodyMedium'} numberOfLines={2}>
                        {option.label}
                      </AppText>
                      {option.subtitle ? (
                        <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
                          {option.subtitle}
                        </AppText>
                      ) : null}
                    </View>
                    {selected ? <Ionicons name="checkmark-circle" size={22} color={colors.primary} /> : null}
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 600,
    maxHeight: '84%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 16,
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  headerText: {
    flex: 1,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderRadius: 16,
    minHeight: 54,
  },
  optionText: {
    flex: 1,
    gap: 1,
  },
});
