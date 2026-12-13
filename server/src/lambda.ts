import awsLambdaFastify from '@fastify/aws-lambda';
import type { FastifyInstance } from 'fastify';
import type { APIGatewayProxyEventV2, Context } from 'aws-lambda';

type ApiHandler = awsLambdaFastify.PromiseHandler<APIGatewayProxyEventV2>;

let cachedApp: FastifyInstance | null = null;
let cachedHandler: ApiHandler | null = null;

async function getHandler(): Promise<ApiHandler> {
  if (!cachedHandler) {
    console.log('[lambda] lazy init: loading app...');
    const { createApp } = await import('./index.js');
    cachedApp = createApp();
    console.log('[lambda] app created, building handler...');
    cachedHandler = awsLambdaFastify<APIGatewayProxyEventV2>(cachedApp);
    console.log('[lambda] handler built');
  }
  return cachedHandler;
}

/** The scheduled purge (EventBridge rule in infrastructure/terraform/purge.tf). */
interface PurgeEvent {
  task: 'purge';
  dryRun?: boolean;
}

function isPurgeEvent(event: unknown): event is PurgeEvent {
  return typeof event === 'object' && event !== null && Reflect.get(event, 'task') === 'purge';
}

// eslint-disable-next-line import/no-default-export
export default async (event: APIGatewayProxyEventV2 | PurgeEvent, context: Context) => {
  if (isPurgeEvent(event)) {
    const { purgeDeleted } = await import('./store/purge.js');
    const report = await purgeDeleted({ dryRun: event.dryRun === true });
    console.log('[lambda] purge', JSON.stringify(report));
    return report;
  }
  const handlerFn = await getHandler();
  return handlerFn(event, context);
};
