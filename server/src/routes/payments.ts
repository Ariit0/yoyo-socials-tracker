import { FastifyInstance } from 'fastify';
import { readStore, updateAttendances, updatePayments } from '../store/index.js';
import { requireAuth } from './auth.js';
import { isValidMinorAmount, socialCurrency } from '../utils/currency.js';
import {
  buildSocialSummary,
  reassignWaitlistPositions,
  syncUnpaidDistributedPayments,
} from '../utils/costCalculator.js';

interface PaymentsQuery {
  paid?: string;
  socialId?: string;
}

interface UpdatePaymentBody {
  paid?: boolean;
  amountMinor?: number; // integer minor units of the social's currency
  participantName?: string;
}

export default async function paymentsPlugin(f: FastifyInstance) {
  f.get<{ Querystring: PaymentsQuery }>('/', { preHandler: requireAuth }, async (request, reply) => {
    const store = await readStore();
    const socialById = new Map(store.socials.map((s) => [s.id, s]));

    let payments = store.payments;
    if (request.query.socialId) {
      payments = payments.filter((p) => p.socialId === request.query.socialId);
    }
    if (request.query.paid === 'true' || request.query.paid === 'false') {
      const wantPaid = request.query.paid === 'true';
      payments = payments.filter((p) => p.paid === wantPaid);
    }

    const enriched = payments
      .map((p) => {
        const social = socialById.get(p.socialId);
        return {
          ...p,
          socialName: social?.name ?? 'Unknown Social',
          socialDate: social?.date ?? '',
          currency: social ? socialCurrency(social) : 'AUD',
        };
      })
      .sort((a, b) => {
        if (a.paid !== b.paid) return a.paid ? 1 : -1;
        return b.createdAt.localeCompare(a.createdAt);
      });

    // Totals add amounts across socials, so they assume one currency (every social is AUD for now).
    let totalOwedMinor = 0;
    let totalPaidMinor = 0;
    for (const p of enriched) {
      if (p.paid) totalPaidMinor += p.amountMinor;
      else totalOwedMinor += p.amountMinor;
    }

    reply.send({
      totalOwedMinor,
      totalPaidMinor,
      payments: enriched,
    });
  });

  f.patch<{ Params: { id: string }; Body: UpdatePaymentBody }>(
    '/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const data = request.body ?? {};
      if (data.amountMinor !== undefined && !isValidMinorAmount(data.amountMinor)) {
        return reply.code(400).send({ error: 'amountMinor must be a non-negative integer (minor units, e.g. cents)' });
      }

      // Look up the payment to find its social.
      const store = await readStore();
      const payment = store.payments.find((p) => p.id === request.params.id);
      if (!payment) return reply.code(404).send({ error: 'Payment not found' });

      const updated = await updatePayments(payment.socialId, (socialPayments) => {
        const target = socialPayments.find((p) => p.id === request.params.id);
        if (!target) return null;

        if (typeof data.participantName === 'string' && data.participantName.trim()) {
          target.participantName = data.participantName.trim();
        }
        if (data.amountMinor !== undefined) {
          target.amountMinor = data.amountMinor;
        }
        if (typeof data.paid === 'boolean') {
          target.paid = data.paid;
          target.paidUTC = data.paid ? new Date().toISOString() : undefined;
        }

        target.updatedUTC = new Date().toISOString();

        return target;
      });

      if (!updated) return reply.code(404).send({ error: 'Payment not found' });
      reply.send(updated);
    }
  );

  f.delete<{ Params: { id: string } }>('/:id', { preHandler: requireAuth }, async (request, reply) => {
    const store = await readStore();
    const payment = store.payments.find((p) => p.id === request.params.id);
    if (!payment) return reply.code(404).send({ error: 'Payment not found' });

    const social = store.socials.find((s) => s.id === payment.socialId);
    if (!social) return reply.code(404).send({ error: 'Social not found' });

    const updatedPayment = await updatePayments(payment.socialId, (socialPayments) => {
      const idx = socialPayments.findIndex((p) => p.id === request.params.id);
      if (idx === -1) return null;
      socialPayments.splice(idx, 1);

      // Reassign waitlist positions based on headcount limit
      if (typeof social.headcountLimit === 'number' && social.headcountLimit > 0) {
        reassignWaitlistPositions(socialPayments, social.headcountLimit);
      }

      return socialPayments;
    });

    if (!updatedPayment) return reply.code(404).send({ error: 'Payment not found' });

    // Cascade delete: remove the payment's attendance record (as self-unregister does).
    await updateAttendances((attendances) => {
      const idx = attendances.findIndex((a) => a.paymentId === request.params.id);
      if (idx >= 0) attendances.splice(idx, 1);
      return attendances;
    });

    // Recalculate distributed costs for remaining attendees.
    const updatedStore = await readStore();
    const updatedSocial = updatedStore.socials.find((s) => s.id === social.id);
    if (updatedSocial) {
      syncUnpaidDistributedPayments(updatedStore.payments, updatedSocial);
      const socialPayments = updatedStore.payments.filter((p) => p.socialId === updatedSocial.id);
      await updatePayments(updatedSocial.id, () => socialPayments);
    }

    // Return the updated social with recalculated totals for the client.
    const finalStore = await readStore();
    const finalSocial = finalStore.socials.find((s) => s.id === social.id);
    const finalPayments = finalStore.payments.filter((p) => p.socialId === social.id);
    reply.send({
      deleted: true,
      social: buildSocialSummary(finalSocial!, finalPayments, finalStore.attendances),
    });
  });
}
