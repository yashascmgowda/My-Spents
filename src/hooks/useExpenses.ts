import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { createExpense, deleteExpense, fetchExpenses, updateExpense } from '@/services/expenses';
import type { ExpenseInput } from '@/lib/types';

export function expenseQueryKey(userId: string | undefined) {
  return ['expenses', userId ?? 'signed-out'] as const;
}

export function useExpenses() {
  const { user } = useAuth();
  const userId = user?.id;
  return useQuery({
    queryKey: expenseQueryKey(userId),
    queryFn: () => fetchExpenses(userId as string),
    enabled: !!userId,
    staleTime: 15_000,
  });
}

function useExpenseMutationBase<TVariables>(
  mutationFn: (userId: string, variables: TVariables) => Promise<unknown>,
) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id;
  return useMutation({
    mutationFn: async (variables: TVariables) => {
      if (!userId) throw new Error('You are not signed in.');
      return mutationFn(userId, variables);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: expenseQueryKey(userId) }),
  });
}

export function useCreateExpense() {
  return useExpenseMutationBase<ExpenseInput>((userId, input) => createExpense(userId, input));
}

export function useUpdateExpense() {
  return useExpenseMutationBase<{ id: string; input: ExpenseInput }>((userId, { id, input }) =>
    updateExpense(userId, id, input),
  );
}

export function useDeleteExpense() {
  return useExpenseMutationBase<string>((userId, id) => deleteExpense(userId, id));
}
