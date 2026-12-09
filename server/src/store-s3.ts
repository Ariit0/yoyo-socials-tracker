import { Attendance, StoreData } from './types.js';
import { migrateTimestamps } from './store/store-migrate.js';

const BUCKET = process.env.S3_BUCKET_NAME;
const REGION = process.env.REGION || 'ap-southeast-2';

if (!BUCKET) throw new Error('S3_BUCKET_NAME environment variable is required for S3 storage');

// Lazy-loaded S3 SDK to avoid cold-start credential chain hangs
let _lazyS3: {
  S3Client: any;
  GetObjectCommand: any;
  PutObjectCommand: any;
  client: any;
} | null = null;

async function getS3(): Promise<{
  S3Client: any;
  GetObjectCommand: any;
  PutObjectCommand: any;
  client: any;
}> {
  if (!_lazyS3) {
    const sdk = await import('@aws-sdk/client-s3');
    const S3Client = sdk.S3Client;
    const GetObjectCommand = sdk.GetObjectCommand;
    const PutObjectCommand = sdk.PutObjectCommand;
    const client = new S3Client({ region: REGION });
    _lazyS3 = { S3Client, GetObjectCommand, PutObjectCommand, client };
  }
  return _lazyS3;
}

function objectKey(name: string): string {
  return `${name}.json`;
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

let writeQueue: Promise<void> = Promise.resolve();

export async function readStore(): Promise<StoreData> {
  let socials: StoreData['socials'] = [];
  try {
    socials = await readJson<StoreData['socials']>(objectKey('socials'));
    if (!Array.isArray(socials)) socials = [];
  } catch (err: unknown) {
    if (isNoSuchKey(err)) return { socials: [], payments: [], attendances: [] };
    throw err;
  }

  const payments: StoreData['payments'] = [];
  for (const social of socials) {
    try {
      const filePayments = await readJson<StoreData['payments']>(objectKey(social.id));
      if (Array.isArray(filePayments)) {
        payments.push(...filePayments);
      }
    } catch (err: unknown) {
      if (isNoSuchKey(err)) continue;
      throw err;
    }
  }

  /** Migrate legacy entities that lack createdUTC/updatedUTC. */
  migrateTimestamps(socials, payments);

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

  return { socials, payments, attendances };
}

export async function readPayments(socialId: string): Promise<StoreData['payments']> {
  try {
    const data = await readJson<StoreData['payments']>(objectKey(socialId));
    return Array.isArray(data) ? data : [];
  } catch (err: unknown) {
    if (isNoSuchKey(err)) return [];
    throw err;
  }
}

export async function updateStore<T>(mutator: (data: StoreData) => T | Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const data = await readStore();
    const before = new Map(data.payments.map((p) => [p.id, p.amount]));

    // Migrate legacy entities that lack createdUTC/updatedUTC (writes back on this call).
    migrateTimestamps(data.socials, data.payments);

    const result = await mutator(data);

    await writeJson(objectKey('socials'), data.socials);

    // Write updated attendances.
    await writeJson(objectKey('attendances'), data.attendances);

    const changedSocials = new Set<string>();
    for (const payment of data.payments) {
      if (before.get(payment.id) !== payment.amount) {
        changedSocials.add(payment.socialId);
      }
    }
    await Promise.all(
      [...changedSocials].map((socialId) => {
        const socialPayments = data.payments.filter((p) => p.socialId === socialId);
        return writeJson(objectKey(socialId), socialPayments);
      })
    );

    return result;
  };

  const next = writeQueue.then(run, run);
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
    const result = await mutator(payments);
    await writeJson(objectKey(socialId), payments);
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
