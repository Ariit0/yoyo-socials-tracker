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
import { DEFAULT_CURRENCY } from '../utils/money';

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
            p.id === id ? { ...p, paid, paidUTC: paid ? new Date().toISOString() : undefined } : p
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
    onSuccess: (response) => {
      // Replace the social with the server's version — waitlist positions and
      // summary are recalculated after deletion.
      if (response.social) {
        queryClient.setQueryData(SOCIALS_QUERY_KEY, (old: SocialSummary[] | undefined) =>
          (old || []).map((s) =>
            s.id === response.social!.id ? response.social! : s
          )
        );
      }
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
      const previousSocials = queryClient.getQueryData<SocialSummary[]>(SOCIALS_QUERY_KEY);
      const now = new Date().toISOString();
      const optimisticSocial: SocialSummary = {
        id: `pending-${Date.now()}`,
        name: payload.name,
        date: payload.date,
        note: payload.note,
        courtCostPerHourMinor: payload.courtCostPerHourMinor,
        durationHours: payload.durationHours,
        tubesCostPerSessionMinor: payload.tubesCostPerSessionMinor,
        tubesUsed: payload.tubesUsed,
        pricingMode: payload.pricingMode,
        fixedPriceMinor: payload.fixedPriceMinor,
        currency: payload.currency ?? DEFAULT_CURRENCY,
        createdUTC: now,
        updatedUTC: now,
        participants: 0,
        totalParticipants: 0,
        totalCourtCostMinor: 0,
        totalTubesCostMinor: 0,
        totalCostMinor: 0,
        distributedCostMinor: 0,
        chargePerPersonMinor: 0,
        projectedRevenueMinor: 0,
        potentialProfitMinor: 0,
        collectedMinor: 0,
        outstandingMinor: 0,
        attendedCount: 0,
        payments: [],
      };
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
    onSettled: (data) => {
      // Replace with server response — contains correct amount, waitlist position, etc.
      if (data) {
        queryClient.setQueryData(SOCIALS_QUERY_KEY, (old: SocialSummary[] | undefined) =>
          (old || []).map((s) => (s.id === data.social!.id ? data.social! : s))
        );
      }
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
        queryClient.setQueryData(SOCIALS_QUERY_KEY, (old: SocialSummary[] | undefined) =>
          (old || []).map((s) =>
            s.id === id ? { ...s, ...payload } : s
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
      // totals (totalCostMinor, distributedCostMinor, chargePerPersonMinor, etc.) are correct.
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
      // Stop an in-flight refetch from overwriting the optimistic mark with older data.
      await queryClient.cancelQueries({ queryKey: SOCIALS_QUERY_KEY });
      const previousSocials = queryClient.getQueryData(SOCIALS_QUERY_KEY) as
        | SocialSummary[]
        | undefined;
      // Only the social holding this payment changes, and only if the mark really flips.
      queryClient.setQueryData(SOCIALS_QUERY_KEY, (old: SocialSummary[] | undefined) =>
        (old || []).map((s) => {
          const target = s.payments.find((p) => p.id === paymentId);
          if (!target || (target.attended === true) === attended) return s;
          return {
            ...s,
            attendedCount: attended ? s.attendedCount + 1 : Math.max(0, s.attendedCount - 1),
            payments: s.payments.map((p) => (p.id === paymentId ? { ...p, attended } : p)),
          };
        })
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
