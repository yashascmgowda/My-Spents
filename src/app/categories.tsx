import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/contexts/ThemeProvider';
import { useToast } from '@/contexts/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import {
  useAddCategory,
  useCategories,
  useDeleteCategory,
  useUpdateCategory,
} from '@/hooks/useCategories';
import { useExpenses } from '@/hooks/useExpenses';
import {
  CATEGORY_COLOR_OPTIONS,
  CATEGORY_ICON_OPTIONS,
  sortCategories,
} from '@/lib/categories';
import type { Category } from '@/lib/types';
import type { ThemeColors } from '@/theme/themes';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormErrorBanner, InfoBanner } from '@/components/ui/FormBits';
import { CategoryIcon, IconBadge, safeIcon } from '@/components/ui/IconBadge';
import { Input } from '@/components/ui/Input';
import { ErrorView, LoadingView, Screen, ScreenHeader } from '@/components/ui/Screen';

export default function CategoriesScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const confirm = useConfirm();

  const {
    data: categories = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useCategories();
  const { data: expenses = [] } = useExpenses();
  const addCategory = useAddCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('pricetag-outline');
  const [color, setColor] = useState('#6D28D9');
  const [nameError, setNameError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const usage = useMemo(() => {
    const counts = new Map<string, number>();
    for (const expense of expenses) {
      counts.set(expense.category, (counts.get(expense.category) ?? 0) + 1);
    }
    return counts;
  }, [expenses]);

  const sorted = useMemo(() => sortCategories(categories), [categories]);
  const editorUsage = editingCategory ? usage.get(editingCategory.name) ?? 0 : 0;

  const openAdd = () => {
    setEditingCategory(null);
    setName('');
    setIcon('pricetag-outline');
    setColor(colors.primary);
    setNameError(null);
    setSubmitError(null);
    setEditorOpen(true);
  };

  const openEdit = (category: Category) => {
    setEditingCategory(category);
    setName(category.name);
    setIcon(category.icon);
    setColor(category.color);
    setNameError(null);
    setSubmitError(null);
    setEditorOpen(true);
  };

  const closeEditor = () => {
    if (saving) return;
    setEditorOpen(false);
  };

  const handleSave = async () => {
    if (saving) return;
    setSubmitError(null);
    const cleanName = name.trim().replace(/\s+/g, ' ');
    if (!cleanName) {
      setNameError('Category name is required.');
      return;
    }
    if (cleanName.length > 40) {
      setNameError('Category name must be 40 characters or less.');
      return;
    }
    setNameError(null);
    setSaving(true);
    try {
      if (editingCategory) {
        const renamed = cleanName.toLowerCase() !== editingCategory.name.toLowerCase();
        await updateCategory.mutateAsync({
          id: editingCategory.id,
          input: { name: cleanName, icon, color },
        });
        showToast(
          renamed && editorUsage > 0
            ? `Category updated. ${editorUsage} existing ${editorUsage === 1 ? 'transaction uses' : 'transactions use'} the new name.`
            : 'Category updated.',
          'success',
        );
      } else {
        await addCategory.mutateAsync({ name: cleanName, icon, color });
        showToast('Category added.', 'success');
      }
      setEditorOpen(false);
      setEditingCategory(null);
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'Could not save the category. Please try again.';
      setSubmitError(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (category: Category) => {
    if (deletingId) return;
    const count = usage.get(category.name) ?? 0;
    if (category.is_default) {
      showToast('Default categories cannot be deleted. You can rename them instead.', 'info');
      return;
    }
    if (count > 0) {
      showToast(
        `“${category.name}” is used by ${count} ${count === 1 ? 'transaction' : 'transactions'}. Move or delete ${count === 1 ? 'it' : 'them'} before removing this category.`,
        'error',
      );
      return;
    }
    const ok = await confirm({
      title: 'Delete this category?',
      message: `“${category.name}” will be removed from your category list. This cannot be undone.`,
      confirmLabel: 'Delete category',
      cancelLabel: 'Keep it',
      destructive: true,
    });
    if (!ok) return;
    setDeletingId(category.id);
    try {
      await deleteCategory.mutateAsync(category.id);
      showToast('Category deleted.', 'success');
    } catch (deleteError) {
      showToast(deleteError instanceof Error ? deleteError.message : 'Could not delete the category. Please try again.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const displayList = sorted;

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader
        title="Categories"
        subtitle="Manage how your expenses are grouped"
        fallbackRoute="/(tabs)/settings"
        right={
          <Pressable
            onPress={openAdd}
            accessibilityRole="button"
            accessibilityLabel="Add category"
            style={({ pressed }) => [styles.addButton, { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 }]}
          >
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <AppText variant="smallMedium" color="#FFFFFF">
              Add
            </AppText>
          </Pressable>
        }
      />

      {isLoading && categories.length === 0 ? (
        <LoadingView message="Loading categories…" />
      ) : isError && categories.length === 0 ? (
        <ErrorView
          title="Could not load categories"
          message={error instanceof Error ? error.message : 'Check your connection and try again.'}
          onRetry={() => void refetch()}
        />
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <InfoBanner
            tone="info"
            message="Tap the pencil to rename a category, change its icon or change its color. Renaming also updates existing transactions that use it."
          />

          {displayList.length === 0 ? (
            <Card style={{ marginTop: 12 }}>
              <EmptyState
                icon="pricetags-outline"
                title="No categories yet"
                message="Add a category to start grouping your expenses."
                actionLabel="Add category"
                onAction={openAdd}
              />
            </Card>
          ) : (
            <Card padding={14} style={{ marginTop: 12, paddingVertical: 4 }}>
              {displayList.map((category, index) => {
                const count = usage.get(category.name) ?? 0;
                return (
                  <View key={category.id}>
                    <View style={styles.categoryRow}>
                      <CategoryIcon category={category.name} icon={category.icon} color={category.color} size={42} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <AppText variant="title" numberOfLines={1}>
                          {category.name}
                        </AppText>
                        <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ marginTop: 1 }}>
                          {category.is_default ? 'Default' : 'Custom'} · {count} {count === 1 ? 'transaction' : 'transactions'}
                        </AppText>
                      </View>
                      <Pressable
                        onPress={() => openEdit(category)}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit category ${category.name}`}
                        hitSlop={4}
                        style={({ pressed }) => [
                          styles.rowButton,
                          { backgroundColor: colors.primarySoft, opacity: pressed ? 0.65 : 1 },
                        ]}
                      >
                        <Ionicons name="create-outline" size={18} color={colors.primary} />
                      </Pressable>
                      {category.is_default ? (
                        <View
                          accessible
                          accessibilityLabel={`${category.name} is a default category and cannot be deleted`}
                          style={[styles.rowButton, { backgroundColor: colors.surfaceMuted }]}
                        >
                          <Ionicons name="lock-closed-outline" size={16} color={colors.textMuted} />
                        </View>
                      ) : (
                        <Pressable
                          onPress={() => void handleDelete(category)}
                          disabled={deletingId === category.id}
                          accessibilityRole="button"
                          accessibilityLabel={`Delete category ${category.name}`}
                          hitSlop={4}
                          style={({ pressed }) => [
                            styles.rowButton,
                            { backgroundColor: colors.dangerSoft, opacity: pressed ? 0.65 : 1 },
                          ]}
                        >
                          {deletingId === category.id ? (
                            <ActivityIndicator size="small" color={colors.danger} />
                          ) : (
                            <Ionicons name="trash-outline" size={17} color={colors.danger} />
                          )}
                        </Pressable>
                      )}
                    </View>
                    {index < displayList.length - 1 ? (
                      <View style={[styles.divider, { backgroundColor: colors.border }]} />
                    ) : null}
                  </View>
                );
              })}
            </Card>
          )}

          {categories.length > 0 ? (
            <AppText variant="caption" color={colors.textMuted} center style={{ marginTop: 12, lineHeight: 17 }}>
              Default categories can be renamed and restyled, but not deleted. Custom categories can be deleted only when no transactions use them.
            </AppText>
          ) : null}
        </ScrollView>
      )}

      {/* Add / edit sheet */}
      <Modal visible={editorOpen} transparent animationType="slide" onRequestClose={closeEditor} statusBarTranslucent>
        <KeyboardAvoidingView
          style={[styles.modalRoot, { backgroundColor: colors.overlay }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={closeEditor} accessibilityLabel="Close category editor" />
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: colors.surface,
                paddingBottom: Math.max(insets.bottom, 16),
                shadowColor: colors.shadow,
              },
            ]}
          >
            <View style={[styles.sheetHandle, { backgroundColor: colors.border }]} />
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <AppText variant="h3">{editingCategory ? 'Edit category' : 'Add category'}</AppText>
                <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }}>
                  {editingCategory ? 'Changes appear on every matching transaction.' : 'Create a category that fits your spending.'}
                </AppText>
              </View>
              <Pressable
                onPress={closeEditor}
                accessibilityRole="button"
                accessibilityLabel="Close category editor"
                hitSlop={8}
                style={({ pressed }) => [
                  styles.closeButton,
                  { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <FormErrorBanner message={submitError} />

              {editingCategory?.is_default ? (
                <InfoBanner
                  tone="info"
                  message="This is a default category. You can rename it, change its icon and change its color, but it cannot be deleted."
                />
              ) : null}

              <View style={[styles.preview, { backgroundColor: colors.surfaceMuted }]}>
                <IconBadge icon={icon} color={color} size={52} iconSize={25} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    PREVIEW
                  </AppText>
                  <AppText variant="title" numberOfLines={1} style={{ marginTop: 2 }}>
                    {name.trim() || 'Category name'}
                  </AppText>
                </View>
              </View>

              <Input
                label="Category name"
                required
                value={name}
                onChangeText={(text) => {
                  setName(text);
                  if (nameError) setNameError(null);
                  if (submitError) setSubmitError(null);
                }}
                placeholder="e.g. Subscriptions"
                leftIcon="pricetag-outline"
                autoCapitalize="sentences"
                autoFocus={!editingCategory}
                maxLength={40}
                error={nameError}
                hint="Up to 40 characters. Names are not case-sensitive duplicates."
              />

              <View>
                <AppText variant="label" style={{ marginBottom: 8 }}>
                  Icon
                </AppText>
                <View style={styles.iconGrid}>
                  {CATEGORY_ICON_OPTIONS.map((option) => {
                    const selected = icon === option.icon;
                    return (
                      <Pressable
                        key={option.icon}
                        onPress={() => setIcon(option.icon)}
                        accessibilityRole="button"
                        accessibilityLabel={`Icon ${option.label}`}
                        accessibilityState={{ selected }}
                        style={({ pressed }) => [
                          styles.iconTile,
                          {
                            backgroundColor: selected ? colors.primary : colors.surfaceMuted,
                            opacity: pressed ? 0.7 : 1,
                          },
                        ]}
                      >
                        <Ionicons name={safeIcon(option.icon)} size={20} color={selected ? '#FFFFFF' : colors.textSecondary} />
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View>
                <AppText variant="label" style={{ marginBottom: 8 }}>
                  Color
                </AppText>
                <View style={styles.colorGrid}>
                  {CATEGORY_COLOR_OPTIONS.map((option) => {
                    const selected = color.toLowerCase() === option.toLowerCase();
                    return (
                      <Pressable
                        key={option}
                        onPress={() => setColor(option)}
                        accessibilityRole="button"
                        accessibilityLabel={`Color ${option}`}
                        accessibilityState={{ selected }}
                        style={({ pressed }) => [
                          styles.colorSwatch,
                          {
                            backgroundColor: option,
                            borderColor: selected ? colors.text : 'transparent',
                            opacity: pressed ? 0.75 : 1,
                          },
                        ]}
                      >
                        {selected ? <Ionicons name="checkmark" size={17} color="#FFFFFF" /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.modalActions}>
                <View style={{ flex: 1 }}>
                  <Button label="Cancel" variant="outline" onPress={closeEditor} disabled={saving} />
                </View>
                <View style={{ flex: 1.5 }}>
                  <Button
                    label={editingCategory ? 'Save changes' : 'Add category'}
                    icon="checkmark"
                    onPress={() => void handleSave()}
                    loading={saving}
                    disabled={saving}
                  />
                </View>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: {
      paddingHorizontal: 18,
      paddingTop: 2,
      paddingBottom: 36,
      width: '100%',
      maxWidth: 680,
      alignSelf: 'center',
    },
    addButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 42,
      paddingHorizontal: 13,
      borderRadius: 14,
    },
    categoryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 10,
      minHeight: 62,
    },
    rowButton: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      marginLeft: 52,
    },
    modalRoot: {
      flex: 1,
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    modalSheet: {
      width: '100%',
      maxWidth: 560,
      maxHeight: '92%',
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingTop: 10,
      shadowOffset: { width: 0, height: -8 },
      shadowOpacity: 0.18,
      shadowRadius: 24,
      elevation: 18,
    },
    sheetHandle: {
      width: 42,
      height: 4,
      borderRadius: 2,
      alignSelf: 'center',
      marginBottom: 10,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      paddingHorizontal: 20,
      paddingBottom: 10,
    },
    closeButton: {
      width: 36,
      height: 36,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalContent: {
      paddingHorizontal: 20,
      paddingBottom: 10,
      gap: 15,
    },
    preview: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 12,
      borderRadius: 16,
    },
    iconGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    iconTile: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    colorGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    colorSwatch: {
      width: 34,
      height: 34,
      borderRadius: 17,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalActions: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 2,
    },
  });
}
