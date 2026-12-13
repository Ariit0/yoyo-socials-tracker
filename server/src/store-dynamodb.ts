import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';
import type { Attendance, Payment, StoreData } from './types.js';
import { migrateMoney, migrateTimestamps } from './store/store-migrate.js';

const TABLE_NAME = process.env.DYNAMODB_TABLE_NAME;
const REGION = process.env.REGION || 'ap-southeast-2';

if (!TABLE_NAME) {
  throw new Error(
    'DYNAMODB_TABLE_NAME environment variable is required for DynamoDB storage'
  );
}

const client = new DynamoDBClient({ region: REGION });
const docClient = DynamoDBDocumentClient.from(client);

const PK_STORE = 'STORE#socials';
const PK_PAYMENTS_PREFIX = 'PAYMENTS#';

async function getItem(id: string): Promise<Record<string, unknown> | undefined> {
  const result = await docClient.send(
    new GetCommand({ TableName: TABLE_NAME, Key: { id } })
  );
  return result.Item;
}

async function putItem(item: Record<string, unknown>): Promise<void> {
  await docClient.send(
    new PutCommand({ TableName: TABLE_NAME, Item: item })
  );
}

async function queryByPrefix(prefix: string): Promise<Record<string, unknown>[]> {
  const result = await docClient.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'begins_with(id, :prefix)',
      ExpressionAttributeValues: { ':prefix': prefix },
    })
  );
  return result.Items ?? [];
}

/** Read the persisted socials and payments store from DynamoDB. */
export async function readStore(): Promise<StoreData> {
  const storeItem = await getItem(PK_STORE);
  const socials: StoreData['socials'] =
    (storeItem?.socials as StoreData['socials']) ?? [];

  const paymentItems = await queryByPrefix(PK_PAYMENTS_PREFIX);
  const payments: StoreData['payments'] = paymentItems.flatMap((item) => {
    const socialId = item.id as string;
    const paymentsForSocial = (item.payments as Payment[]) ?? [];
    return paymentsForSocial.map((p) => ({ ...p, socialId }));
  });

  /** Migrate legacy entities that lack createdUTC/updatedUTC. */
  migrateTimestamps(socials, payments);
  migrateMoney(socials, payments);

  return {
    socials,
    payments,
    attendances: [],
  };
}
export async function readPayments(socialId: string): Promise<Payment[]> {
  const item = await getItem(`${PK_PAYMENTS_PREFIX}${socialId}`);
  return (item?.payments as Payment[]) ?? [];
}

/**
 * Update socials and persist any payment changes made by the mutator.
 */
export async function updateStore<T>(
  mutator: (data: StoreData) => T | Promise<T>
): Promise<T> {
  const data = await readStore();

  const before = new Map(data.payments.map((p) => [p.id, p.amountMinor]));

  // Migrate legacy entities that lack createdUTC/updatedUTC (writes back on this call).
  migrateTimestamps(data.socials, data.payments);
  migrateMoney(data.socials, data.payments);

  const result = await mutator(data);

  // Write updated socials.
  await putItem({ id: PK_STORE, socials: data.socials });

  // Persist any payment changes made in-place by the mutator.
  const changedSocials = new Set<string>();
  for (const payment of data.payments) {
    if (before.get(payment.id) !== payment.amountMinor) {
      changedSocials.add(payment.socialId);
    }
  }
  await Promise.all(
    [...changedSocials].map((socialId) => {
      const socialPayments = data.payments.filter(
        (p) => p.socialId === socialId
      );
      return putItem({
        id: `${PK_PAYMENTS_PREFIX}${socialId}`,
        payments: socialPayments,
      });
    })
  );

  return result;
}

/** Update a single social's payments in DynamoDB. */
export async function updatePayments<T>(
  socialId: string,
  mutator: (payments: Payment[]) => T | Promise<T>
): Promise<T> {
  const payments = await readPayments(socialId);
  // Migrate legacy payments that lack createdUTC/updatedUTC (writes back on this call).
  migrateTimestamps([], payments);
  migrateMoney([], payments);
  const result = await mutator(payments);
  await putItem({
    id: `${PK_PAYMENTS_PREFIX}${socialId}`,
    payments,
  });
  return result;
}

export async function readAttendances(): Promise<Attendance[]> {
  return [];
}

export async function updateAttendances<T>(
  mutator: (attendances: Attendance[]) => T | Promise<T>
): Promise<T> {
  const attendances: Attendance[] = [];
  const result = await mutator(attendances);
  return result;
}
