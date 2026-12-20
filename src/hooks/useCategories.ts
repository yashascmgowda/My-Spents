import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { expenseQueryKey } from '@/hooks/useExpenses';
import { addCategory, deleteCategory, fetchCategories, updateCategory } from '@/services/categories';
import type { CategoryInput } from '@/lib/types';

export function categoriesQueryKey(userId: string | undefined) {
  return ['categories', userId ?? 'signed-out'] as const;
}

export function useCategories() {
  const { user } = useAuth();
  const userId = user?.id;
  return useQuery({
    queryKey: categoriesQueryKey(userId),
    queryFn: () => fetchCategories(userId as string),
    enabled: !!userId,
    staleTime: 60_000,
  });
}

export function useAddCategory() {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CategoryInput) => {
      if (!userId) throw new Error('You are not signed in.');
      return addCategory(userId, input);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: categoriesQueryKey(userId) }),
  });
}

export function useUpdateCategory() {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: CategoryInput }) => {
      if (!userId) throw new Error('You are not signed in.');
      await updateCategory(userId, id, input);
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: categoriesQueryKey(userId) }),
        queryClient.invalidateQueries({ queryKey: expenseQueryKey(userId) }),
      ]),
  });
}

export function useDeleteCategory() {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!userId) throw new Error('You are not signed in.');
      await deleteCategory(id);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: categoriesQueryKey(userId) }),
  });
}
