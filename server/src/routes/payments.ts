import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { readStore, updateStore, updatePayments } from '../store/index.js';
import { requireAuth } from './auth.js';
import {
  buildSocialSummary,
  reassignWaitlistPositions,
  roundCurrency,
  syncUnpaidDistributedPayments,
} from '../utils/costCalculator.js';

interface PaymentsQuery {
  paid?: string;
  socialId?: string;
}

interface UpdatePaymentBody {
  paid?: boolean;
  amount?: number;
  participantName?: string;
}

export default async function paymentsPlugin(f: FastifyInstance) {
  f.get('/', async (request: FastifyRequest<{ Querystring: PaymentsQuery }>, reply: FastifyReply) => {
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
        };
      })
      .sort((a, b) => {
        if (a.paid !== b.paid) return a.paid ? 1 : -1;
        return b.createdAt.localeCompare(a.createdAt);
      });

    let totalOwed = 0;
    let totalPaid = 0;
    for (const p of enriched) {
      if (p.paid) totalPaid += p.amount;
      else totalOwed += p.amount;
    }

    reply.send({
      totalOwed: roundCurrency(totalOwed),
      totalPaid: roundCurrency(totalPaid),
      payments: enriched,
    });
  });

  f.patch<{ Params: { id: string }; Body: UpdatePaymentBody }>(
    '/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const data = request.body ?? {};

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
        if (typeof data.amount === 'number' && Number.isFinite(data.amount) && data.amount >= 0) {
          target.amount = roundCurrency(data.amount);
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
      social: buildSocialSummary(finalSocial!, finalPayments),
    });
  });
}
