import { awsLambdaFastify } from '@fastify/aws-lambda';
import type { FastifyInstance } from 'fastify';
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2, Handler } from 'aws-lambda';

let cachedApp: FastifyInstance | null = null;
let cachedHandler: Handler | null = null;

async function getHandler(): Promise<Handler> {
  if (!cachedHandler) {
    console.log('[lambda] lazy init: loading app...');
    const { createApp } = await import('./index.js');
    cachedApp = createApp();
    console.log('[lambda] app created, building handler...');
    cachedHandler = awsLambdaFastify(cachedApp);
    console.log('[lambda] handler built');
  }
  return cachedHandler!;
}

// eslint-disable-next-line import/no-default-export
export default async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const handlerFn = await getHandler();
  return handlerFn(event, {} as any, undefined as any);
};
