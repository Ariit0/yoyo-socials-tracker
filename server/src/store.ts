import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Payment, Social } from './types';

export interface StoreData {
  socials: Social[];
  payments: Payment[];
}

const DEFAULT_DATA_PATH = path.resolve(__dirname, '../../data/store.json');

function getDataPath(): string {
  return process.env.DATA_FILE ? path.resolve(process.env.DATA_FILE) : DEFAULT_DATA_PATH;
}

let writeQueue: Promise<void> = Promise.resolve();

/** Read the persisted socials and payments store from disk, creating an empty store if absent. */
export async function readStore(): Promise<StoreData> {
  const filePath = getDataPath();
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      socials: Array.isArray(parsed.socials) ? parsed.socials : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
      return { socials: [], payments: [] };
    }
    throw err;
  }
}

/** Update the store atomically using a serialized read-modify-write queue. */
export async function updateStore<T>(mutator: (data: StoreData) => Promise<T> | T): Promise<T> {
  const run = async (): Promise<T> => {
    const data = await readStore();
    const result = await mutator(data);
    const filePath = getDataPath();
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.tmp`;
    await fs.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8');
    await fs.rename(tempPath, filePath);
    return result;
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}
