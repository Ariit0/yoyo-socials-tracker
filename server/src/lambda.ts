import { awsLambdaFastify } from '@fastify/aws-lambda';
import { createApp } from './index';

const app = createApp();

// eslint-disable-next-line import/no-default-export
export default awsLambdaFastify(app);
