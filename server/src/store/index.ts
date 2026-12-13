import type { Attendance, DrinkOrder, CatalogDrink, Payment, SocialDrink, StoreData } from '../types.js';
import { migrateDrinkOrders } from './store-migrate.js';

let _readStore: (() => Promise<StoreData>) | undefined;
let _updateStore: ((mutator: (data: StoreData) => unknown) => Promise<unknown>) | undefined;
let _readPayments: ((socialId: string) => Promise<Payment[]>) | undefined;
let _updatePayments: (
  socialId: string,
  mutator: (payments: Payment[]) => unknown
) => Promise<unknown> | undefined;
let _readAttendances: (() => Promise<Attendance[]>) | undefined;
let _updateAttendances: (
  mutator: (attendances: Attendance[]) => unknown
) => Promise<unknown> | undefined;

/** Drinks and per-social file functions — every backend module must export these. */
interface DrinksBackend {
  deleteSocialFiles(socialId: string): Promise<void>;
  readCatalogDrinks(): Promise<CatalogDrink[]>;
  updateCatalogDrinks<T>(mutator: (drinks: CatalogDrink[]) => T | Promise<T>): Promise<T>;
  readDrinkMenu(socialId: string): Promise<SocialDrink[]>;
  updateDrinkMenu<T>(socialId: string, mutator: (drinks: SocialDrink[]) => T | Promise<T>): Promise<T>;
  readDrinkOrders(socialId: string): Promise<DrinkOrder[]>;
  updateDrinkOrders<T>(socialId: string, mutator: (orders: DrinkOrder[]) => T | Promise<T>): Promise<T>;
}
let _drinks: DrinksBackend | undefined;

async function ensureS3() {
  if (!_readStore) {
    const s3 = await import('../store-s3.js');
    _readStore = s3.readStore;
    _updateStore = s3.updateStore;
    _readPayments = s3.readPayments;
    _updatePayments = s3.updatePayments;
    _readAttendances = s3.readAttendances;
    _updateAttendances = s3.updateAttendances;
    _drinks = s3;
  }
}

async function ensureLocal() {
  const local = await import('../store.js');
  _readStore = local.readStore;
  _updateStore = local.updateStore;
  _readPayments = local.readPayments;
  _updatePayments = local.updatePayments;
  _readAttendances = local.readAttendances;
  _updateAttendances = local.updateAttendances;
  _drinks = local;
}

// Environment-based storage selection: S3 (AWS) > local file (development)
const USE_S3 = process.env.USE_S3 === 'true';

// Lazy initialization: ensureS3()/ensureLocal() called per-request below
// (no eager module-load-time initialization to avoid cold-start hangs)

export type { StoreData };

export const readStore: () => Promise<StoreData> = USE_S3
  ? async () => {
      await ensureS3();
      return _readStore!();
    }
  : async () => {
      await ensureLocal();
      return _readStore!();
    };

export const updateStore = <T>(mutator: (data: StoreData) => T | Promise<T>): Promise<T> =>
  USE_S3
    ? (async () => {
        await ensureS3();
        return _updateStore!(mutator) as Promise<T>;
      })()
    : (async () => {
        await ensureLocal();
        return _updateStore!(mutator) as Promise<T>;
      })();

export const readPayments: (socialId: string) => Promise<Payment[]> = USE_S3
  ? async (socialId) => {
      await ensureS3();
      return _readPayments!(socialId);
    }
  : async (socialId) => {
      await ensureLocal();
      return _readPayments!(socialId);
    };

export const updatePayments = <T>(
  socialId: string,
  mutator: (payments: Payment[]) => T | Promise<T>
): Promise<T> =>
  USE_S3
    ? (async () => {
        await ensureS3();
        return _updatePayments!(socialId, mutator) as Promise<T>;
      })()
    : (async () => {
        await ensureLocal();
        return _updatePayments!(socialId, mutator) as Promise<T>;
      })();

export const readAttendances: () => Promise<Attendance[]> = USE_S3
  ? async () => {
      await ensureS3();
      return _readAttendances!();
    }
  : async () => {
      await ensureLocal();
      return _readAttendances!();
    };

export const updateAttendances = <T>(
  mutator: (attendances: Attendance[]) => T | Promise<T>
): Promise<T> =>
  USE_S3
    ? (async () => {
        await ensureS3();
        return _updateAttendances!(mutator) as Promise<T>;
      })()
    : (async () => {
        await ensureLocal();
        return _updateAttendances!(mutator) as Promise<T>;
      })();

async function drinksBackend(): Promise<DrinksBackend> {
  if (USE_S3) await ensureS3();
  else await ensureLocal();
  return _drinks!;
}

export const readCatalogDrinks = async (): Promise<CatalogDrink[]> =>
  (await drinksBackend()).readCatalogDrinks();

export const updateCatalogDrinks = async <T>(
  mutator: (drinks: CatalogDrink[]) => T | Promise<T>
): Promise<T> => (await drinksBackend()).updateCatalogDrinks(mutator);

export const readDrinkMenu = async (socialId: string): Promise<SocialDrink[]> =>
  (await drinksBackend()).readDrinkMenu(socialId);

export const updateDrinkMenu = async <T>(
  socialId: string,
  mutator: (drinks: SocialDrink[]) => T | Promise<T>
): Promise<T> => (await drinksBackend()).updateDrinkMenu(socialId, mutator);

// Orders are migrated here, once for both backends (see migrateDrinkOrders).
export const readDrinkOrders = async (socialId: string): Promise<DrinkOrder[]> =>
  migrateDrinkOrders(await (await drinksBackend()).readDrinkOrders(socialId));

export const updateDrinkOrders = async <T>(
  socialId: string,
  mutator: (orders: DrinkOrder[]) => T | Promise<T>
): Promise<T> =>
  (await drinksBackend()).updateDrinkOrders(socialId, (orders) => mutator(migrateDrinkOrders(orders)));

/** Delete a social's own files (payments, drink menu, drink orders). For purging only. */
export const deleteSocialFiles = async (socialId: string): Promise<void> =>
  (await drinksBackend()).deleteSocialFiles(socialId);
