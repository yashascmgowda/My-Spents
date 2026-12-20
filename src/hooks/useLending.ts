import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import {
  createLending,
  createRepayment,
  deleteLending,
  deleteRepayment,
  fetchLendingRecords,
  fetchRepayments,
  updateLending,
  updateRepayment,
} from '@/services/lending';
import type { LendingInput, RepaymentInput } from '@/lib/types';

export function lendingQueryKey(userId: string | undefined) {
  return ['lending', userId ?? 'signed-out'] as const;
}

export function repaymentsQueryKey(userId: string | undefined) {
  return ['repayments', userId ?? 'signed-out'] as const;
}

export function useLendingRecords() {
  const { user } = useAuth();
  const userId = user?.id;
  return useQuery({
    queryKey: lendingQueryKey(userId),
    queryFn: () => fetchLendingRecords(userId as string),
    enabled: !!userId,
    staleTime: 15_000,
  });
}

export function useRepayments() {
  const { user } = useAuth();
  const userId = user?.id;
  return useQuery({
    queryKey: repaymentsQueryKey(userId),
    queryFn: () => fetchRepayments(userId as string),
    enabled: !!userId,
    staleTime: 15_000,
  });
}

function useLendingMutationBase<TVariables>(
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
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: lendingQueryKey(userId) }),
        queryClient.invalidateQueries({ queryKey: repaymentsQueryKey(userId) }),
      ]),
  });
}

export function useCreateLending() {
  return useLendingMutationBase<LendingInput>((userId, input) => createLending(userId, input));
}

export function useUpdateLending() {
  return useLendingMutationBase<{ id: string; input: LendingInput }>((userId, { id, input }) =>
    updateLending(userId, id, input),
  );
}

export function useDeleteLending() {
  return useLendingMutationBase<string>((userId, id) => deleteLending(userId, id));
}

export function useCreateRepayment() {
  return useLendingMutationBase<RepaymentInput>((userId, input) => createRepayment(userId, input));
}

export function useUpdateRepayment() {
  return useLendingMutationBase<{
    id: string;
    input: Pick<RepaymentInput, 'amount' | 'repayment_date' | 'description'>;
  }>((userId, { id, input }) => updateRepayment(userId, id, input));
}

export function useDeleteRepayment() {
  return useLendingMutationBase<string>((userId, id) => deleteRepayment(userId, id));
}
