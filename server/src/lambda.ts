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

/**
 * Maintenance tasks, invoked directly rather than through API Gateway: `purge` runs every 14 days
 * (EventBridge rule in infrastructure/terraform/purge.tf); `seed-drinks` is run by hand
 * (Lambda console → Test, event `{ "task": "seed-drinks" }`).
 */
type TaskEvent = { task: 'purge'; dryRun?: boolean } | { task: 'seed-drinks' };

function isTaskEvent(event: unknown): event is TaskEvent {
  if (typeof event !== 'object' || event === null) return false;
  const task = Reflect.get(event, 'task');
  return task === 'purge' || task === 'seed-drinks';
}

// eslint-disable-next-line import/no-default-export
export default async (event: APIGatewayProxyEventV2 | TaskEvent, context: Context) => {
  if (isTaskEvent(event)) {
    if (event.task === 'seed-drinks') {
      const { seedDrinkCatalog } = await import('./store/seed-drinks.js');
      const report = await seedDrinkCatalog();
      console.log('[lambda] seed-drinks', JSON.stringify(report));
      return report;
    }
    const { purgeDeleted } = await import('./store/purge.js');
    const report = await purgeDeleted({ dryRun: event.dryRun === true });
    console.log('[lambda] purge', JSON.stringify(report));
    return report;
  }
  const handlerFn = await getHandler();
  return handlerFn(event, context);
};
