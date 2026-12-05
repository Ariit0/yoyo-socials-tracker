import fastify from 'fastify';
import cors from '@fastify/cors';
import socialRouter from './routes/socials';
import paymentRouter from './routes/payments';
import authRouter from './routes/auth';

export function createApp() {
  const app = fastify();

  app.register(cors, { origin: true });
  app.get('/', async () => {
    return { message: 'Badminton Social Tracker API' };
  });

  app.register(authRouter, { prefix: '/auth' });
  app.register(socialRouter, { prefix: '/socials' });
  app.register(paymentRouter, { prefix: '/payments' });

  return app;
}

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 4000;

if (require.main === module) {
  const app = createApp();
  app.listen({ port: PORT }, (err, address) => {
    if (err) {
      console.error(err);
      process.exit(1);
    }
    console.log(`Server listening on ${address}`);
  });
}
