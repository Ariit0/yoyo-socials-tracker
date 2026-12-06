import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { StoreData } from './types';

const BUCKET = process.env.S3_BUCKET_NAME;
const REGION = process.env.REGION || 'ap-southeast-2';

if (!BUCKET) throw new Error('S3_BUCKET_NAME environment variable is required for S3 storage');

// Lazy-initialized S3 client to avoid cold-start credential resolution hangs
let _s3: S3Client | undefined;

function getS3(): S3Client {
  if (!_s3) {
    _s3 = new S3Client({ region: REGION });
  }
  return _s3;
}

function objectKey(name: string): string {
  return `${name}.json`;
}

async function readJson<T>(objectKey: string): Promise<T> {
  const { Body } = await getS3().send(new GetObjectCommand({ Bucket: BUCKET, Key: objectKey }));
  if (!Body) throw new Error(`S3 object not found: ${objectKey}`);
  const raw = await Body.transformToString();
  return JSON.parse(raw) as T;
}

async function writeJson(objectKey: string, data: unknown): Promise<void> {
  await getS3().send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: objectKey,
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
    if ((err as { code?: string })?.code === 'NoSuchKey') return { socials: [], payments: [] };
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
      if ((err as { code?: string })?.code === 'NoSuchKey') continue;
      throw err;
    }
  }

  return { socials, payments };
}

export async function readPayments(socialId: string): Promise<StoreData['payments']> {
  try {
    const data = await readJson<StoreData['payments']>(objectKey(socialId));
    return Array.isArray(data) ? data : [];
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'NoSuchKey') return [];
    throw err;
  }
}

export async function updateStore<T>(mutator: (data: StoreData) => T | Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const data = await readStore();
    const before = new Map(data.payments.map((p) => [p.id, p.amount]));

    const result = await mutator(data);

    await writeJson(objectKey('socials'), data.socials);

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
    const result = await mutator(payments);
    await writeJson(objectKey(socialId), payments);
    return result;
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}
