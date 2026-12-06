import { awsLambdaFastify } from '@fastify/aws-lambda';
import { createApp } from './index';

console.log('[lambda] cold start initiated', { memory: process.memoryUsage() });

const app = createApp();

console.log('[lambda] createApp() completed', { memory: process.memoryUsage() });

// eslint-disable-next-line import/no-default-export
export default awsLambdaFastify(app);
