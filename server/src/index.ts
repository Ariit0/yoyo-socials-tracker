import fastify from 'fastify';
import cors from '@fastify/cors';
import socialRouter from './routes/socials.js';
import paymentRouter from './routes/payments.js';
import authRouter, { extendTokenExpiry, REFRESHED_TOKEN_HEADER } from './routes/auth.js';
import { stripSecretFields } from './utils/registrationToken.js';
import pingRouter from './routes/ping.js';
import attendanceRouter from './routes/attendance.js';
import drinksRouter from './routes/drinks.js';
import { pathToFileURL } from 'node:url';

console.log('[index] module loaded, creating app...', { memory: process.memoryUsage() });

export function createApp() {
  console.log('[index] fastify() constructor called');
  const app = fastify();
  console.log('[index] fastify() created');

  app.register(cors, { origin: true, exposedHeaders: [REFRESHED_TOKEN_HEADER] });
  app.addHook('onRequest', extendTokenExpiry);
  // Remove server-only fields (registrationTokenHash) from every JSON response, so no route can leak them.
  app.addHook('preSerialization', async (_request, _reply, payload) => stripSecretFields(payload));
  app.get('/', async () => {
    return { message: 'Badminton Social Tracker API' };
  });

  app.register(pingRouter, { prefix: '/badminton/ping' });
  app.register(authRouter, { prefix: '/badminton/auth' });
  app.register(socialRouter, { prefix: '/badminton/socials' });
  app.register(paymentRouter, { prefix: '/badminton/payments' });
  app.register(attendanceRouter, { prefix: '/badminton/attendances' });
  app.register(drinksRouter, { prefix: '/badminton/drinks' });

  return app;
}

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 4000;
// should work across linux mac and windows
const isEntry = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntry) {
  const app = createApp();
  app.listen({ port: PORT }, (err, address) => {
    if (err) {
      console.error(err);
      process.exit(1);
    }
    console.log(`Server listening on ${address}`);
  });
}
