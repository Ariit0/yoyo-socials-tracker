import type { Payment, StoreData } from '../types.js';

let _readStore: (() => Promise<StoreData>) | undefined;
let _updateStore: ((mutator: (data: StoreData) => unknown) => Promise<unknown>) | undefined;
let _readPayments: ((socialId: string) => Promise<Payment[]>) | undefined;
let _updatePayments: (
  socialId: string,
  mutator: (payments: Payment[]) => unknown
) => Promise<unknown> | undefined;

async function ensureS3() {
  if (!_readStore) {
    const s3 = await import('../store-s3.js');
    _readStore = s3.readStore;
    _updateStore = s3.updateStore;
    _readPayments = s3.readPayments;
    _updatePayments = s3.updatePayments;
  }
}

async function ensureLocal() {
  const local = await import('../store.js');
  _readStore = local.readStore;
  _updateStore = local.updateStore;
  _readPayments = local.readPayments;
  _updatePayments = local.updatePayments;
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
