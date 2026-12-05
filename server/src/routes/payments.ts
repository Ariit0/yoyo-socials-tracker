import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { readStore, updateStore, updatePayments } from '../store/index';
import { roundCurrency, syncUnpaidDistributedPayments } from '../utils/costCalculator';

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

  f.patch(
    '/:id',
    async (
      request: FastifyRequest<{ Params: { id: string }; Body: UpdatePaymentBody }>,
      reply: FastifyReply
    ) => {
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
          target.paidAt = data.paid ? new Date().toISOString() : undefined;
        }

        return target;
      });

      if (!updated) return reply.code(404).send({ error: 'Payment not found' });
      reply.send(updated);
    }
  );

  f.delete('/:id', async (request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
    const deleted = await updateStore((store) => {
      const payment = store.payments.find((p) => p.id === request.params.id);
      if (!payment) return false;

      const social = store.socials.find((s) => s.id === payment.socialId);
      const socialPayments = store.payments.filter((p) => p.socialId === payment.socialId);
      const idx = socialPayments.findIndex((p) => p.id === request.params.id);
      if (idx === -1) return false;
      socialPayments.splice(idx, 1);

      if (social) {
        syncUnpaidDistributedPayments(store.payments, social);
      }

      return true;
    });

    if (!deleted) return reply.code(404).send({ error: 'Payment not found' });
    reply.send({ deleted: true });
  });
}
