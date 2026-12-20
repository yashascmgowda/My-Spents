import type { Category } from './types';

export interface CategoryMeta {
  id?: string;
  name: string;
  icon: string;
  color: string;
  is_default?: boolean;
  sort_order?: number;
}

export const DEFAULT_CATEGORIES: CategoryMeta[] = [
  { name: 'Food & Dining', icon: 'restaurant-outline', color: '#F97316', is_default: true, sort_order: 1 },
  { name: 'Groceries', icon: 'basket-outline', color: '#16A34A', is_default: true, sort_order: 2 },
  { name: 'Transportation', icon: 'car-outline', color: '#2563EB', is_default: true, sort_order: 3 },
  { name: 'Shopping', icon: 'bag-handle-outline', color: '#DB2777', is_default: true, sort_order: 4 },
  { name: 'Bills & Utilities', icon: 'receipt-outline', color: '#0D9488', is_default: true, sort_order: 5 },
  { name: 'Entertainment', icon: 'film-outline', color: '#9333EA', is_default: true, sort_order: 6 },
  { name: 'Health & Medical', icon: 'medkit-outline', color: '#E11D48', is_default: true, sort_order: 7 },
  { name: 'Travel', icon: 'airplane-outline', color: '#0284C7', is_default: true, sort_order: 8 },
  { name: 'Education', icon: 'school-outline', color: '#4F46E5', is_default: true, sort_order: 9 },
  { name: 'Rent & Housing', icon: 'home-outline', color: '#B45309', is_default: true, sort_order: 10 },
  { name: 'Personal Care', icon: 'sparkles-outline', color: '#C026D3', is_default: true, sort_order: 11 },
  { name: 'Family', icon: 'people-outline', color: '#059669', is_default: true, sort_order: 12 },
  { name: 'Other', icon: 'ellipsis-horizontal-circle-outline', color: '#64748B', is_default: true, sort_order: 13 },
];

export const CATEGORY_ICON_OPTIONS: { icon: string; label: string }[] = [
  { icon: 'restaurant-outline', label: 'Dining' },
  { icon: 'cafe-outline', label: 'Coffee' },
  { icon: 'fast-food-outline', label: 'Fast food' },
  { icon: 'basket-outline', label: 'Groceries' },
  { icon: 'cart-outline', label: 'Shopping cart' },
  { icon: 'bag-handle-outline', label: 'Shopping bag' },
  { icon: 'car-outline', label: 'Car' },
  { icon: 'bus-outline', label: 'Bus' },
  { icon: 'bicycle-outline', label: 'Bicycle' },
  { icon: 'airplane-outline', label: 'Travel' },
  { icon: 'receipt-outline', label: 'Bills' },
  { icon: 'flash-outline', label: 'Electricity' },
  { icon: 'water-outline', label: 'Water' },
  { icon: 'phone-portrait-outline', label: 'Phone' },
  { icon: 'wifi-outline', label: 'Internet' },
  { icon: 'film-outline', label: 'Movies' },
  { icon: 'game-controller-outline', label: 'Games' },
  { icon: 'musical-notes-outline', label: 'Music' },
  { icon: 'medkit-outline', label: 'Medical' },
  { icon: 'fitness-outline', label: 'Fitness' },
  { icon: 'school-outline', label: 'Education' },
  { icon: 'book-outline', label: 'Books' },
  { icon: 'home-outline', label: 'Home' },
  { icon: 'sparkles-outline', label: 'Personal care' },
  { icon: 'shirt-outline', label: 'Clothing' },
  { icon: 'people-outline', label: 'Family' },
  { icon: 'paw-outline', label: 'Pets' },
  { icon: 'gift-outline', label: 'Gifts' },
  { icon: 'construct-outline', label: 'Repairs' },
  { icon: 'briefcase-outline', label: 'Work' },
  { icon: 'pricetag-outline', label: 'General' },
  { icon: 'ellipsis-horizontal-circle-outline', label: 'Other' },
];

export const CATEGORY_COLOR_OPTIONS = [
  '#F97316',
  '#16A34A',
  '#2563EB',
  '#DB2777',
  '#0D9488',
  '#9333EA',
  '#E11D48',
  '#0284C7',
  '#4F46E5',
  '#B45309',
  '#C026D3',
  '#059669',
  '#64748B',
  '#16A34A',
  '#0891B2',
  '#CA8A04',
];

export const FALLBACK_CATEGORY_META: CategoryMeta = {
  name: 'Other',
  icon: 'pricetag-outline',
  color: '#64748B',
};

const defaultByName = new Map(DEFAULT_CATEGORIES.map((category) => [category.name.toLowerCase(), category]));

export function getCategoryMeta(
  name: string,
  categories?: Pick<Category, 'name' | 'icon' | 'color'>[] | null,
): CategoryMeta {
  const fromDb = categories?.find((category) => category.name.toLowerCase() === name.toLowerCase());
  if (fromDb) {
    return { name: fromDb.name, icon: fromDb.icon || FALLBACK_CATEGORY_META.icon, color: fromDb.color || FALLBACK_CATEGORY_META.color };
  }
  const fallback = defaultByName.get(name.toLowerCase());
  if (fallback) {
    return { ...fallback, name };
  }
  return { ...FALLBACK_CATEGORY_META, name: name || 'Other' };
}

export function sortCategories(categories: Category[]): Category[] {
  return [...categories].sort((a, b) => {
    if (a.is_default !== b.is_default) return a.is_default ? -1 : 1;
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return a.name.localeCompare(b.name);
  });
}
