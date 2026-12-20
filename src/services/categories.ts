import { sortCategories } from '@/lib/categories';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { Category, CategoryInput } from '@/lib/types';

type Row = Record<string, unknown>;

function mapCategory(row: Row): Category {
  return {
    id: String(row.id ?? ''),
    user_id: String(row.user_id ?? ''),
    name: String(row.name ?? 'Other'),
    icon: String(row.icon ?? 'pricetag-outline'),
    color: String(row.color ?? '#6D28D9'),
    is_default: Boolean(row.is_default),
    sort_order: Number(row.sort_order) || 100,
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  };
}

async function selectCategories(userId: string): Promise<Category[]> {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .eq('user_id', userId)
    .order('is_default', { ascending: false })
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw error;
  return sortCategories((data ?? []).map((row) => mapCategory(row as Row)));
}

export async function fetchCategories(userId: string): Promise<Category[]> {
  try {
    let categories = await selectCategories(userId);
    if (categories.length === 0) {
      // Covers accounts created before the migration or if seeding was skipped.
      const { error } = await supabase.rpc('ensure_user_setup');
      if (error) {
        throw new Error(friendlyError(error, 'Could not prepare your categories. Please try again.'));
      }
      categories = await selectCategories(userId);
    }
    return categories;
  } catch (error) {
    throw new Error(friendlyError(error, 'Could not load your categories. Please try again.'));
  }
}

export function validateCategoryInput(input: CategoryInput): string | null {
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (!name) return 'Category name is required.';
  if (name.length > 40) return 'Category name must be 40 characters or less.';
  if (!input.icon) return 'Choose an icon.';
  if (!/^#[0-9A-Fa-f]{6}$/.test(input.color)) return 'Choose a color.';
  return null;
}

export async function addCategory(userId: string, input: CategoryInput): Promise<Category> {
  const validation = validateCategoryInput(input);
  if (validation) throw new Error(validation);
  const { data, error } = await supabase
    .from('categories')
    .insert({
      user_id: userId,
      name: input.name.trim().replace(/\s+/g, ' '),
      icon: input.icon,
      color: input.color,
      is_default: false,
      sort_order: 100,
    })
    .select('*')
    .single();
  if (error) throw new Error(friendlyError(error, 'Could not add the category. Please try again.'));
  if (!data) throw new Error('Could not add the category. Please try again.');
  return mapCategory(data as Row);
}

/** Renames a category and updates its icon and color. Renaming updates its expenses too. */
export async function updateCategory(userId: string, categoryId: string, input: CategoryInput): Promise<void> {
  const validation = validateCategoryInput(input);
  if (validation) throw new Error(validation);
  const { error } = await supabase.rpc('update_category', {
    p_category_id: categoryId,
    p_new_name: input.name.trim().replace(/\s+/g, ' '),
    p_icon: input.icon,
    p_color: input.color,
  });
  if (error) throw new Error(friendlyError(error, 'Could not update the category. Please try again.'));
  void userId;
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_category', { p_category_id: categoryId });
  if (error) throw new Error(friendlyError(error, 'Could not delete the category. Please try again.'));
}
