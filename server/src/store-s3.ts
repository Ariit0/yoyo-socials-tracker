import { Attendance, DrinkOrder, CatalogDrink, SocialDrink, StoreData } from './types.js';
import { migrateMoney, migrateTimestamps } from './store/store-migrate.js';

const BUCKET = process.env.S3_BUCKET_NAME;
const REGION = process.env.REGION || 'ap-southeast-2';

if (!BUCKET) throw new Error('S3_BUCKET_NAME environment variable is required for S3 storage');

// Lazy-loaded S3 SDK to avoid cold-start credential chain hangs
let _lazyS3: {
  S3Client: any;
  GetObjectCommand: any;
  PutObjectCommand: any;
  DeleteObjectCommand: any;
  client: any;
} | null = null;

async function getS3(): Promise<{
  S3Client: any;
  GetObjectCommand: any;
  PutObjectCommand: any;
  DeleteObjectCommand: any;
  client: any;
}> {
  if (!_lazyS3) {
    const sdk = await import('@aws-sdk/client-s3');
    const S3Client = sdk.S3Client;
    const GetObjectCommand = sdk.GetObjectCommand;
    const PutObjectCommand = sdk.PutObjectCommand;
    const DeleteObjectCommand = sdk.DeleteObjectCommand;
    const client = new S3Client({ region: REGION });
    _lazyS3 = { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand, client };
  }
  return _lazyS3;
}

function objectKey(name: string): string {
  return `${name}.json`;
}

function paymentsObjectKey(socialId: string): string {
  return `payments/${socialId}.json`;
}

/** Pre-f2b7402 key of a social's payments ({socialId}.json). Read-only fallback. */
function legacyPaymentsObjectKey(socialId: string): string {
  return objectKey(socialId);
}

const DRINK_CATALOG_KEY = 'drinks/catalog.json';

function drinkMenuObjectKey(socialId: string): string {
  return `drinks/menus/${socialId}.json`;
}

function drinkOrdersObjectKey(socialId: string): string {
  return `drinks/orders/${socialId}.json`;
}

/** Check if an error represents a missing S3 object (NoSuchKey). */
function isNoSuchKey(err: unknown): boolean {
  const e = err as Record<string, unknown>;
  return e?.code === 'NoSuchKey' || e?.name === 'NoSuchKey';
}

async function readJson<T>(key: string): Promise<T> {
  const { GetObjectCommand, client } = await getS3();
  const { Body } = await client.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
  if (!Body) throw new Error(`S3 object not found: ${key}`);
  const raw = await Body.transformToString();
  return JSON.parse(raw) as T;
}

async function writeJson(key: string, data: unknown): Promise<void> {
  const { PutObjectCommand, client } = await getS3();
  await client.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      ContentType: 'application/json',
      Body: JSON.stringify(data, null, 2),
    })
  );
}

/** Single global write queue — serialises all mutations (store, payments, attendances). */
let writeQueue: Promise<void> = Promise.resolve();

export async function readStore(): Promise<StoreData> {
  let socials: StoreData['socials'] = [];
  try {
    socials = await readJson<StoreData['socials']>(objectKey('socials'));
    if (!Array.isArray(socials)) socials = [];
  } catch (err: unknown) {
    if (
      isNoSuchKey(err)
    )
      return {
        socials: [],
        payments: [],
        attendances: [],
      };
    throw err;
  }

  const payments: StoreData['payments'] = [];
  for (const social of socials) {
    payments.push(...(await readPaymentsObject(social.id)));
  }

  /** Migrate legacy entities that lack createdUTC/updatedUTC. */
  migrateTimestamps(socials, payments);
  migrateMoney(socials, payments);

  let attendances: StoreData['attendances'] = [];
  try {
    attendances = await readJson<StoreData['attendances']>(objectKey('attendances'));
    if (!Array.isArray(attendances)) attendances = [];
  } catch (err: unknown) {
    if (isNoSuchKey(err)) {
      // File doesn't exist yet; keep empty array.
    } else {
      throw err;
    }
  }

  return {
    socials,
    payments,
    attendances,
  };
}

/** Read one payments object, returning null if it does not exist. */
async function readPaymentsAt(key: string): Promise<StoreData['payments'] | null> {
  try {
    const data = await readJson<StoreData['payments']>(key);
    return Array.isArray(data) ? data : [];
  } catch (err: unknown) {
    if (isNoSuchKey(err)) return null;
    throw err;
  }
}

/**
 * Read a social's payments from payments/{socialId}.json, falling back to the legacy
 * {socialId}.json. Writes always go to the new key, so a social migrates on its next write.
 */
async function readPaymentsObject(socialId: string): Promise<StoreData['payments']> {
  return (
    (await readPaymentsAt(paymentsObjectKey(socialId))) ??
    (await readPaymentsAt(legacyPaymentsObjectKey(socialId))) ??
    []
  );
}

export async function readPayments(socialId: string): Promise<StoreData['payments']> {
  const payments = await readPaymentsObject(socialId);
  migrateTimestamps([], payments);
  migrateMoney([], payments);
  return payments;
}

export async function updateStore<T>(mutator: (data: StoreData) => T | Promise<T>): Promise<T> {
  const MAX_RETRIES = 3;

  const run = async (attempt: number): Promise<T> => {
    const data = await readStore();

    // Snapshot payment versions before mutation for change detection.
    const beforeAmounts = new Map(data.payments.map((p) => [p.id, p.amountMinor]));
    const beforeVersions = new Map(data.payments.map((p) => [p.id, p.version]));

    // Migrate legacy entities that lack createdUTC/updatedUTC (writes back on this call).
    migrateTimestamps(data.socials, data.payments);
    migrateMoney(data.socials, data.payments);

    const result = await mutator(data);

    // Verify versions haven't changed for payments that will be written back.
    const changedSocials = new Set<string>();
    for (const payment of data.payments) {
      if (beforeAmounts.get(payment.id) !== payment.amountMinor) {
        changedSocials.add(payment.socialId);
      }
    }

    // Check versions only for payments that are being written (amount changed).
    for (const payment of data.payments) {
      if (changedSocials.has(payment.socialId)) {
        const expectedVersion = beforeVersions.get(payment.id);
        if (expectedVersion !== undefined && payment.version !== expectedVersion) {
          // Version changed — concurrent mutation detected.
          if (attempt < MAX_RETRIES) {
            return run(attempt + 1);
          }
          throw new Error(`Optimistic lock conflict after ${MAX_RETRIES} retries (payment: ${payment.id})`);
        }
      }
    }

    // Bump version for every payment in changed socials (right before write).
    for (const payment of data.payments) {
      if (changedSocials.has(payment.socialId)) {
        payment.version = (payment.version ?? 0) + 1;
      }
    }

    await writeJson(objectKey('socials'), data.socials);

    // Write updated attendances.
    await writeJson(objectKey('attendances'), data.attendances);

    // Persist any payment changes made in-place by the mutator.
    await Promise.all(
      [...changedSocials].map((socialId) => {
        const socialPayments = data.payments.filter((p) => p.socialId === socialId);
        return writeJson(paymentsObjectKey(socialId), socialPayments);
      })
    );

    return result;
  };

  const next = writeQueue.then(() => run(0), (err) => {
    throw err;
  });
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}

export async function updatePayments<T>(
  socialId: string,
  mutator: (payments: StoreData['payments']) => T | Promise<T>
): Promise<T> {
  const run = async (): Promise<T> => {
    const payments = await readPayments(socialId);
    // Migrate legacy payments that lack createdUTC/updatedUTC (writes back on this call).
    migrateTimestamps([], payments);
    migrateMoney([], payments);
    const result = await mutator(payments);
    // Bump version for all payments in this social (right before write).
    for (const payment of payments) {
      payment.version = (payment.version ?? 0) + 1;
    }
    await writeJson(paymentsObjectKey(socialId), payments);
    return result;
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}

export async function readAttendances(): Promise<Attendance[]> {
  try {
    const data = await readJson<Attendance[]>(objectKey('attendances'));
    return Array.isArray(data) ? data : [];
  } catch (err: unknown) {
    if (isNoSuchKey(err)) return [];
    throw err;
  }
}

export async function updateAttendances<T>(
  mutator: (attendances: Attendance[]) => T | Promise<T>
): Promise<T> {
  const run = async (): Promise<T> => {
    const attendances = await readAttendances();
    const result = await mutator(attendances);
    await writeJson(objectKey('attendances'), attendances);
    return result;
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}

/** Read a JSON array object, returning [] if it does not exist. */
async function readJsonArray<T>(key: string): Promise<T[]> {
  try {
    const data = await readJson<T[]>(key);
    return Array.isArray(data) ? data : [];
  } catch (err: unknown) {
    if (isNoSuchKey(err)) return [];
    throw err;
  }
}

/** Read-mutate-write a JSON array object through the shared write queue. */
function updateJsonArray<E, T>(key: string, mutator: (items: E[]) => T | Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const items = await readJsonArray<E>(key);
    const result = await mutator(items);
    await writeJson(key, items);
    return result;
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}

export function readCatalogDrinks(): Promise<CatalogDrink[]> {
  return readJsonArray<CatalogDrink>(DRINK_CATALOG_KEY);
}

export function updateCatalogDrinks<T>(mutator: (drinks: CatalogDrink[]) => T | Promise<T>): Promise<T> {
  return updateJsonArray(DRINK_CATALOG_KEY, mutator);
}

export function readDrinkMenu(socialId: string): Promise<SocialDrink[]> {
  return readJsonArray<SocialDrink>(drinkMenuObjectKey(socialId));
}

export function updateDrinkMenu<T>(
  socialId: string,
  mutator: (drinks: SocialDrink[]) => T | Promise<T>
): Promise<T> {
  return updateJsonArray(drinkMenuObjectKey(socialId), mutator);
}

export function readDrinkOrders(socialId: string): Promise<DrinkOrder[]> {
  return readJsonArray<DrinkOrder>(drinkOrdersObjectKey(socialId));
}

export function updateDrinkOrders<T>(
  socialId: string,
  mutator: (orders: DrinkOrder[]) => T | Promise<T>
): Promise<T> {
  return updateJsonArray(drinkOrdersObjectKey(socialId), mutator);
}

/**
 * Delete a social's own objects: payments (new and legacy keys), drink menu and drink orders.
 * Used when a soft-deleted social is purged. Deleting a missing key is not an error; with
 * bucket versioning the old versions stay recoverable.
 */
export function deleteSocialFiles(socialId: string): Promise<void> {
  const run = async (): Promise<void> => {
    const { DeleteObjectCommand, client } = await getS3();
    const keys = [
      paymentsObjectKey(socialId),
      legacyPaymentsObjectKey(socialId),
      drinkMenuObjectKey(socialId),
      drinkOrdersObjectKey(socialId),
    ];
    await Promise.all(keys.map((key) => client.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }))));
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}
