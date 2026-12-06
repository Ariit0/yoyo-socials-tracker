import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

export default async function pingPlugin(f: FastifyInstance) {
  f.get('/', async (_request: FastifyRequest, reply: FastifyReply) => {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  });
}
