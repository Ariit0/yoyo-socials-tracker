import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listSocials,
  updatePayment,
  deletePayment,
  softDeleteSocial,
  createSocial,
  addPayments,
  updateSocial,
  toggleAttendance,
} from '../api';
import { SocialSummary, Payment, UpdateSocialInput } from '../types';
import { addToast } from '../contexts/ToastStore';

export const SOCIALS_QUERY_KEY = ['socials'] as const;

export function useCheckMutationError<TData, TError>(mutation: {
  isLoading: boolean;
  isIdle: boolean;
  error: TError | null;
  isSuccess: boolean;
  isError: boolean;
}) {
  return mutation.isLoading || (!mutation.isIdle && !mutation.isSuccess && !mutation.isError);
}

export function useSocialMutations() {
  const queryClient = useQueryClient();

  const togglePaidMutation = useMutation({
    mutationFn: ({ id, paid }: { id: string; paid: boolean }) =>
      updatePayment(id, { paid }),
    onMutate: async ({ id, paid }) => {
      const previousSocials = queryClient.getQueryData(SOCIALS_QUERY_KEY) as
        | SocialSummary[]
        | undefined;
      queryClient.setQueryData(SOCIALS_QUERY_KEY, (old: SocialSummary[] | undefined) =>
        (old || []).map((s) => ({
          ...s,
          payments: s.payments.map((p) =>
            p.id === id ? { ...p, paid, paidAt: paid ? new Date().toISOString() : undefined } : p
          ),
        }))
      );
      return { previousSocials };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previousSocials) {
        queryClient.setQueryData(SOCIALS_QUERY_KEY, ctx.previousSocials);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: SOCIALS_QUERY_KEY });
    },
  });

  const deletePaymentMutation = useMutation({
    mutationFn: (paymentId: string) => deletePayment(paymentId),
    onMutate: async (paymentId) => {
      const previousSocials = queryClient.getQueryData(SOCIALS_QUERY_KEY) as
        | SocialSummary[]
        | undefined;
      queryClient.setQueryData(SOCIALS_QUERY_KEY, (old: SocialSummary[] | undefined) =>
        (old || []).map((s) => ({
          ...s,
          payments: s.payments.filter((p) => p.id !== paymentId),
        }))
      );
      // Show toast with undo for the optimistic delete.
      const previousState = previousSocials;
      addToast({
        message: 'Attendee removed',
        undoLabel: 'Undo',
        variant: 'info',
        onUndo: () => {
          queryClient.setQueryData(SOCIALS_QUERY_KEY, previousState);
        },
      });
      return { previousSocials };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previousSocials) {
        queryClient.setQueryData(SOCIALS_QUERY_KEY, ctx.previousSocials);
      }
    },
    onSettled: () => {
      // Invalidate to refetch from server so recalculated totals are correct.
      // We avoid manual setQueryData replacement because the server's social
      // object may still contain the deleted payment, overwriting the
      // optimistic removal.
      void queryClient.invalidateQueries({ queryKey: SOCIALS_QUERY_KEY });
    },
  });

  const deleteSocialMutation = useMutation({
    mutationFn: (socialId: string) =>
      softDeleteSocial(socialId, new Date().toISOString()),
    onMutate: async (socialId) => {
      // Cancel any outgoing refetches so they don't overwrite our optimistic change.
      await queryClient.cancelQueries({ queryKey: SOCIALS_QUERY_KEY });
      const previousSocials = queryClient.getQueryData(SOCIALS_QUERY_KEY) as
        | SocialSummary[]
        | undefined;
      // Optimistically remove the social from the list.
      queryClient.setQueryData(SOCIALS_QUERY_KEY, (old: SocialSummary[] | undefined) =>
        (old || []).filter((s) => s.id !== socialId)
      );
      return { previousSocials };
    },
    onError: (_err, _vars, ctx) => {
      // Rollback on error.
      if (ctx?.previousSocials) {
        queryClient.setQueryData(SOCIALS_QUERY_KEY, ctx.previousSocials);
      }
    },
    onSettled: (data, error, socialId, ctx) => {
      // Invalidate to sync with server state.
      void queryClient.invalidateQueries({ queryKey: SOCIALS_QUERY_KEY });

      // Show undo toast after the refetch, so the social is already gone
      // from the cache and the undo callback can find it.
      if (!error && ctx?.previousSocials) {
        const deletedSocial = ctx.previousSocials.find((s) => s.id === socialId);
        if (deletedSocial) {
          addToast({
            message: 'Session deleted',
            undoLabel: 'Undo',
            variant: 'info',
            onUndo: () => {
              // Undo calls the API to clear `deletedUTC` on the server,
              // then invalidates to refetch and bring the social back.
              void queryClient.cancelQueries({ queryKey: SOCIALS_QUERY_KEY });
              void softDeleteSocial(socialId, null).then(() => {
                void queryClient.invalidateQueries({ queryKey: SOCIALS_QUERY_KEY });
              });
            },
          });
        }
      }
    },
  });

  const createSocialMutation = useMutation({
    mutationFn: (payload: Parameters<typeof createSocial>[0]) => createSocial(payload),
    onMutate: async (payload) => {
      const previousSocials = queryClient.getQueryData(SOCIALS_QUERY_KEY) as
        | SocialSummary[]
        | undefined;
      const optimisticSocial = {
        id: `pending-${Date.now()}`,
        name: payload.name,
        date: payload.date,
        note: payload.note,
        courtCostPerHour: payload.courtCostPerHour,
        durationHours: payload.durationHours,
        tubesCostPerSession: payload.tubesCostPerSession,
        tubesUsed: payload.tubesUsed,
        pricingMode: payload.pricingMode,
        fixedPrice: payload.fixedPrice,
        createdUTC: new Date().toISOString(),
        updatedUTC: new Date().toISOString(),
        participants: 0,
        totalCourtCost: 0,
        totalTubesCost: 0,
        totalCost: 0,
        distributedCost: 0,
        chargePerPerson: 0,
        projectedRevenue: 0,
        potentialProfit: 0,
        collectedAmount: 0,
        outstandingAmount: 0,
        attendedCount: 0,
        payments: [],
      } as SocialSummary;
      queryClient.setQueryData(SOCIALS_QUERY_KEY, (old: SocialSummary[] | undefined) =>
        old ? [optimisticSocial, ...old] : [optimisticSocial]
      );
      return { previousSocials };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previousSocials) {
        queryClient.setQueryData(SOCIALS_QUERY_KEY, ctx.previousSocials);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: SOCIALS_QUERY_KEY });
    },
  });

  const addPaymentMutation = useMutation({
    mutationFn: ({ socialId, participantName }: { socialId: string; participantName: string }) =>
      addPayments(socialId, { participantName }),
    onMutate: async ({ socialId, participantName }) => {
      const previousSocials = queryClient.getQueryData(SOCIALS_QUERY_KEY) as
        | SocialSummary[]
        | undefined;
      const newPayment: Payment = {
        id: `pending-${Date.now()}`,
        socialId,
        participantName,
        amount: 0,
        paid: false,
        paidAt: undefined,
        createdAt: new Date().toISOString(),
      };
      queryClient.setQueryData(SOCIALS_QUERY_KEY, (old: SocialSummary[] | undefined) =>
        (old || []).map((s) =>
          s.id === socialId ? { ...s, payments: [...s.payments, newPayment] } : s
        )
      );
      return { previousSocials };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previousSocials) {
        queryClient.setQueryData(SOCIALS_QUERY_KEY, ctx.previousSocials);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: SOCIALS_QUERY_KEY });
    },
  });

  const updateSocialMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof updateSocial>[1] }) =>
      updateSocial(id, payload),
    onMutate: async ({ id, payload }) => {
      const previousSocials = queryClient.getQueryData(SOCIALS_QUERY_KEY) as
        | SocialSummary[]
        | undefined;
      const previousSocial = previousSocials?.find((s) => s.id === id);
      if (previousSocial) {
        // Optimistically update known fields; exclude internal flags like syncUnpaidAmounts.
        const { syncUnpaidAmounts, ...optimisticPayload } =
          payload as UpdateSocialInput & { syncUnpaidAmounts?: boolean };
        queryClient.setQueryData(SOCIALS_QUERY_KEY, (old: SocialSummary[] | undefined) =>
          (old || []).map((s) =>
            s.id === id ? { ...s, ...optimisticPayload } : s
          )
        );
      }
      return { previousSocials };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previousSocials) {
        queryClient.setQueryData(SOCIALS_QUERY_KEY, ctx.previousSocials);
      }
    },
    onSettled: (data) => {
      // Replace optimistic data with the actual server response so recalculated
      // totals (totalCost, distributedCost, chargePerPerson, etc.) are correct.
      // No refetch needed — this is seamless.
      if (data) {
        queryClient.setQueryData(SOCIALS_QUERY_KEY, (old: SocialSummary[] | undefined) =>
          (old || []).map((s) => (s.id === data.id ? data : s))
        );
      }
    },
  });

  const toggleAttendanceMutation = useMutation({
    mutationFn: ({ paymentId, attended }: { paymentId: string; attended: boolean }) =>
      toggleAttendance(paymentId, attended),
    onMutate: async ({ paymentId, attended }) => {
      const previousSocials = queryClient.getQueryData(SOCIALS_QUERY_KEY) as
        | SocialSummary[]
        | undefined;
      queryClient.setQueryData(SOCIALS_QUERY_KEY, (old: SocialSummary[] | undefined) =>
        (old || []).map((s) => ({
          ...s,
          attendedCount: attended ? s.attendedCount + 1 : Math.max(0, s.attendedCount - 1),
        }))
      );
      return { previousSocials };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previousSocials) {
        queryClient.setQueryData(SOCIALS_QUERY_KEY, ctx.previousSocials);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: SOCIALS_QUERY_KEY });
    },
  });

  return {
    togglePaid: async (payment: Payment) => {
      await togglePaidMutation.mutateAsync({ id: payment.id, paid: !payment.paid });
    },
    deletePayment: async (paymentId: string) => {
      await deletePaymentMutation.mutateAsync(paymentId);
    },
    deleteSocial: async (socialId: string) => {
      await deleteSocialMutation.mutateAsync(socialId);
    },
    createSocial: async (payload: Parameters<typeof createSocial>[0]) => {
      await createSocialMutation.mutateAsync(payload);
    },
    addAttendee: async (socialId: string, participantName: string) => {
      await addPaymentMutation.mutateAsync({ socialId, participantName });
    },
    updateSocial: async (socialId: string, payload: Parameters<typeof updateSocial>[1]) => {
      await updateSocialMutation.mutateAsync({ id: socialId, payload });
    },
    toggleAttendance: async (paymentId: string, attended: boolean) => {
      await toggleAttendanceMutation.mutateAsync({ paymentId, attended });
    },
    togglePaidMutation,
    deletePaymentMutation,
    deleteSocialMutation,
    createSocialMutation,
    addPaymentMutation,
    updateSocialMutation,
    toggleAttendanceMutation,
  };
}

export function useDashboard() {
  const socialsQuery = useQuery({
    queryKey: SOCIALS_QUERY_KEY,
    queryFn: listSocials,
  });

  const { data: socials = [] } = socialsQuery;

  const mutations = useSocialMutations();

  return {
    socials,
    socialsQuery,
    ...mutations,
  };
}
