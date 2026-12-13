import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { readStore, updateAttendances } from '../store/index.js';
import { requireAuth } from './auth.js';

interface ToggleAttendanceBody {
  attended: boolean;
}

export default async function attendancePlugin(f: FastifyInstance) {
  f.patch<{ Params: { paymentId: string }; Body: ToggleAttendanceBody }>(
    '/:paymentId',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { attended } = request.body;
      if (typeof attended !== 'boolean') {
        return reply.code(400).send({ error: 'attended must be a boolean' });
      }

      // Verify the payment exists.
      const store = await readStore();
      const payment = store.payments.find((p) => p.id === request.params.paymentId);
      if (!payment) return reply.code(404).send({ error: 'Payment not found' });

      const now = new Date().toISOString();

      const result = await updateAttendances((attendances) => {
        const existingIdx = attendances.findIndex((a) => a.paymentId === request.params.paymentId);

        if (existingIdx >= 0) {
          attendances[existingIdx] = {
            paymentId: request.params.paymentId,
            attended,
            updatedUTC: now,
          };
        } else {
          attendances.push({
            paymentId: request.params.paymentId,
            attended,
            updatedUTC: now,
          });
        }

        return attendances;
      });

      reply.send({
        paymentId: request.params.paymentId,
        attended,
        updatedUTC: now,
      });
    }
  );

  // Delete attendances when a payment is deleted — handled in payments route via store.
  // We export a helper for cascade cleanup.
  f.addHook('onClose', async () => {
    // No cleanup needed.
  });
}
