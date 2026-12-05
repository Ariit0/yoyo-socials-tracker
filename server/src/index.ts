import fastify from 'fastify';
import cors from '@fastify/cors';
import socialRouter from './routes/socials';
import paymentRouter from './routes/payments';

const app = fastify();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 4000;

app.register(cors, { origin: true });
app.get('/', async () => {
  return { message: 'Badminton Social Tracker API' };
});

app.register(socialRouter, { prefix: '/socials' });
app.register(paymentRouter, { prefix: '/payments' });

app.listen({ port: PORT }, (err, address) => {
  if (err) {
    console.error(err);
    process.exit(1);
  }
  console.log(`Server listening on ${address}`);
});
