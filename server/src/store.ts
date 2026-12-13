import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Attendance, DrinkOrder, CatalogDrink, Payment, Social, SocialDrink, StoreData } from './types.js';
import { migrateMoney, migrateTimestamps } from './store/store-migrate.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');

function socialsPath(): string {
  return path.join(DATA_DIR, 'socials.json');
}

function paymentsPath(socialId: string): string {
  return path.join(DATA_DIR, 'payments', `${socialId}.json`);
}

/** Pre-d357c40 location of a social's payments (data/{socialId}.json). Read-only fallback. */
function legacyPaymentsPath(socialId: string): string {
  return path.join(DATA_DIR, `${socialId}.json`);
}

function attendancesPath(): string {
  return path.join(DATA_DIR, 'attendances.json');
}

function drinkCatalogPath(): string {
  return path.join(DATA_DIR, 'drinks', 'catalog.json');
}

function drinkMenuPath(socialId: string): string {
  return path.join(DATA_DIR, 'drinks', 'menus', `${socialId}.json`);
}

function drinkOrdersPath(socialId: string): string {
  return path.join(DATA_DIR, 'drinks', 'orders', `${socialId}.json`);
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
    payments.push(...(await readPaymentsFile(social.id)));
  }

  /** Migrate legacy entities that lack createdUTC/updatedUTC. */
  migrateTimestamps(socials, payments);
  migrateMoney(socials, payments);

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
  };
}

/** Read one payments file, returning null if it does not exist. */
async function readPaymentsAt(filePath: string): Promise<Payment[] | null> {
  try {
    const data = await readJson<Payment[]>(filePath);
    return Array.isArray(data) ? data : [];
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return null;
    throw err;
  }
}

/**
 * Read a social's payments from payments/{socialId}.json, falling back to the legacy
 * {socialId}.json. Writes always go to the new path, so a social migrates on its next write.
 */
async function readPaymentsFile(socialId: string): Promise<Payment[]> {
  return (await readPaymentsAt(paymentsPath(socialId))) ?? (await readPaymentsAt(legacyPaymentsPath(socialId))) ?? [];
}

/** Read payments for a single social from its dedicated file. */
export async function readPayments(socialId: string): Promise<Payment[]> {
  const payments = await readPaymentsFile(socialId);
  migrateTimestamps([], payments);
  migrateMoney([], payments);
  return payments;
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
    migrateMoney([], payments);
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

/** Read a JSON array file, returning [] if it does not exist. */
async function readJsonArray<T>(filePath: string): Promise<T[]> {
  try {
    const data = await readJson<T[]>(filePath);
    return Array.isArray(data) ? data : [];
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return [];
    throw err;
  }
}

/** Read-mutate-write a JSON array file through the shared write queue. */
function updateJsonArray<E, T>(filePath: string, mutator: (items: E[]) => T | Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const items = await readJsonArray<E>(filePath);
    const result = await mutator(items);
    await writeJson(filePath, items);
    return result;
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}

/** Read the global drink catalog. */
export function readCatalogDrinks(): Promise<CatalogDrink[]> {
  return readJsonArray<CatalogDrink>(drinkCatalogPath());
}

/** Update the global drink catalog atomically. */
export function updateCatalogDrinks<T>(mutator: (drinks: CatalogDrink[]) => T | Promise<T>): Promise<T> {
  return updateJsonArray(drinkCatalogPath(), mutator);
}

/** Read one social's drink menu. */
export function readDrinkMenu(socialId: string): Promise<SocialDrink[]> {
  return readJsonArray<SocialDrink>(drinkMenuPath(socialId));
}

/** Update one social's drink menu atomically. */
export function updateDrinkMenu<T>(
  socialId: string,
  mutator: (drinks: SocialDrink[]) => T | Promise<T>
): Promise<T> {
  return updateJsonArray(drinkMenuPath(socialId), mutator);
}

/** Read one social's drink orders. */
export function readDrinkOrders(socialId: string): Promise<DrinkOrder[]> {
  return readJsonArray<DrinkOrder>(drinkOrdersPath(socialId));
}

/** Update one social's drink orders atomically. */
export function updateDrinkOrders<T>(
  socialId: string,
  mutator: (orders: DrinkOrder[]) => T | Promise<T>
): Promise<T> {
  return updateJsonArray(drinkOrdersPath(socialId), mutator);
}

/**
 * Delete a social's own files: payments (new and legacy paths), drink menu and drink orders.
 * Used when a soft-deleted social is purged. Missing files are fine.
 */
export function deleteSocialFiles(socialId: string): Promise<void> {
  const run = async (): Promise<void> => {
    const paths = [paymentsPath(socialId), legacyPaymentsPath(socialId), drinkMenuPath(socialId), drinkOrdersPath(socialId)];
    await Promise.all(paths.map((filePath) => fs.rm(filePath, { force: true })));
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}
