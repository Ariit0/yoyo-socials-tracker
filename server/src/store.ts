import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Attendance, DrinkOrder, Payment, Social, StoreData } from './types.js';
import { migrateTimestamps } from './store/store-migrate.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');

function socialsPath(): string {
  return path.join(DATA_DIR, 'socials.json');
}

function paymentsPath(socialId: string): string {
  return path.join(DATA_DIR, 'payments', `${socialId}.json`);
}

function attendancesPath(): string {
  return path.join(DATA_DIR, 'attendances.json');
}

function drinksPath(socialId: string): string {
  return path.join(DATA_DIR, 'drinks', `${socialId}.json`);
}

function readJson<T>(filePath: string): Promise<T> {
  return fs.readFile(filePath, 'utf8').then(JSON.parse);
}

function writeJson(filePath: string, data: unknown): Promise<void> {
  return fs
    .mkdir(path.dirname(filePath), { recursive: true })
    .then(() => {
      const tmp = `${filePath}.tmp`;
      return fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8').then(() => fs.rename(tmp, filePath));
    });
}

let writeQueue: Promise<void> = Promise.resolve();

/** Read the persisted socials and payments store from disk, creating an empty store if absent. */
export async function readStore(): Promise<StoreData> {
  let socials: Social[] = [];
  try {
    socials = await readJson<Social[]>(socialsPath());
    if (!Array.isArray(socials)) socials = [];
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT') throw err;
  }

  const payments: Payment[] = [];
  for (const social of socials) {
    try {
      const filePayments = await readJson<Payment[]>(paymentsPath(social.id));
      if (Array.isArray(filePayments)) {
        payments.push(...filePayments);
      }
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') throw err;
    }
  }

  /** Migrate legacy entities that lack createdUTC/updatedUTC. */
  migrateTimestamps(socials, payments);

  let attendances: Attendance[] = [];
  try {
    attendances = await readJson<Attendance[]>(attendancesPath());
    if (!Array.isArray(attendances)) attendances = [];
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT') throw err;
  }

  return {
    socials,
    payments,
    attendances,
    masterDrinks: [],
    socialDrinksBySocial: new Map(),
  };
}

/** Read payments for a single social from its dedicated file. */
export async function readPayments(socialId: string): Promise<Payment[]> {
  try {
    const data = await readJson<Payment[]>(paymentsPath(socialId));
    return Array.isArray(data) ? data : [];
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return [];
    throw err;
  }
}

/**
 * Update socials and persist any payment changes made by the mutator.
 *
 * The mutator receives { socials, payments } where payments is a flat array
 * loaded from each social's dedicated file.  Mutations to socials are always
 * written back.  Mutations to payments (e.g. syncUnpaidDistributedPayments
 * which adjusts amounts in-place) are detected by comparing payment amounts
 * before/after and writing only the affected social files.
 *
 * Optimistic locking: snapshots payment versions before the mutator, verifies
 * them before writing. If any version has changed (concurrent mutation),
 * retries the entire read-mutate-write cycle (up to 3 attempts).
 */
export async function updateStore<T>(mutator: (data: StoreData) => T | Promise<T>): Promise<T> {
  const MAX_RETRIES = 3;

  const run = async (attempt: number): Promise<T> => {
    const data = await readStore();

    // Snapshot payment versions before mutation for change detection.
    const beforeAmounts = new Map(data.payments.map((p) => [p.id, p.amount]));
    const beforeVersions = new Map(data.payments.map((p) => [p.id, p.version]));

    // Migrate legacy entities that lack createdUTC/updatedUTC (writes back on this call).
    migrateTimestamps(data.socials, data.payments);

    const result = await mutator(data);

    // Verify versions haven't changed for payments that will be written back.
    const changedSocials = new Set<string>();
    for (const payment of data.payments) {
      if (beforeAmounts.get(payment.id) !== payment.amount) {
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

    // Write updated socials list.
    await writeJson(socialsPath(), data.socials);

    // Write updated attendances.
    await writeJson(attendancesPath(), data.attendances);

    // Persist any payment changes made in-place by the mutator.
    await Promise.all(
      [...changedSocials].map((socialId) => {
        const socialPayments = data.payments.filter((p) => p.socialId === socialId);
        return writeJson(paymentsPath(socialId), socialPayments);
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

/** Update a single social's payments file atomically. */
export async function updatePayments<T>(
  socialId: string,
  mutator: (payments: Payment[]) => T | Promise<T>
): Promise<T> {
  const run = async (): Promise<T> => {
    const payments = await readPayments(socialId);
    // Migrate legacy payments that lack createdUTC/updatedUTC (writes back on this call).
    migrateTimestamps([], payments);
    const result = await mutator(payments);
    // Bump version for all payments in this social (right before write).
    for (const payment of payments) {
      payment.version = (payment.version ?? 0) + 1;
    }
    await writeJson(paymentsPath(socialId), payments);
    return result;
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}

/** Read all attendance records. */
export async function readAttendances(): Promise<Attendance[]> {
  try {
    const data = await readJson<Attendance[]>(attendancesPath());
    return Array.isArray(data) ? data : [];
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return [];
    throw err;
  }
}

/** Update all attendance records atomically. */
export async function updateAttendances<T>(
  mutator: (attendances: Attendance[]) => T | Promise<T>
): Promise<T> {
  const run = async (): Promise<T> => {
    const attendances = await readAttendances();
    const result = await mutator(attendances);
    await writeJson(attendancesPath(), attendances);
    return result;
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}

/** Read drink orders for a single social from its dedicated file. */
export async function readDrinks(socialId: string): Promise<DrinkOrder[]> {
  try {
    const data = await readJson<DrinkOrder[]>(drinksPath(socialId));
    return Array.isArray(data) ? data : [];
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return [];
    throw err;
  }
}

/** Update a single social's drink orders file atomically. */
export async function updateDrinks<T>(
  socialId: string,
  mutator: (drinks: DrinkOrder[]) => T | Promise<T>
): Promise<T> {
  const run = async (): Promise<T> => {
    const drinks = await readDrinks(socialId);
    const result = await mutator(drinks);
    await writeJson(drinksPath(socialId), drinks);
    return result;
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}
