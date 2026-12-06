import type { Payment, StoreData } from '../types';

let _readStore: () => Promise<StoreData> | undefined;
let _updateStore: ((mutator: (data: StoreData) => unknown) => Promise<unknown>) | undefined;
let _readPayments: ((socialId: string) => Promise<Payment[]>) | undefined;
let _updatePayments: (
  socialId: string,
  mutator: (payments: Payment[]) => unknown
) => Promise<unknown> | undefined;

function ensureS3() {
  if (!_readStore) {
    const s3 = require('../store-s3') as {
      readStore: typeof _readStore;
      updateStore: typeof _updateStore;
      readPayments: typeof _readPayments;
      updatePayments: typeof _updatePayments;
    };
    _readStore = s3.readStore;
    _updateStore = s3.updateStore;
    _readPayments = s3.readPayments;
    _updatePayments = s3.updatePayments;
  }
}

function ensureLocal() {
  const local = require('../store') as {
    readStore: typeof _readStore;
    updateStore: typeof _updateStore;
    readPayments: typeof _readPayments;
    updatePayments: typeof _updatePayments;
  };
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
  ? () => {
      ensureS3();
      return _readStore!() as Promise<StoreData>;
    }
  : () => {
      ensureLocal();
      return _readStore!() as Promise<StoreData>;
    };

export const updateStore = <T>(mutator: (data: StoreData) => T | Promise<T>): Promise<T> =>
  USE_S3
    ? (() => {
        ensureS3();
        return _updateStore!(mutator) as Promise<T>;
      })()
    : (() => {
        ensureLocal();
        return _updateStore!(mutator) as Promise<T>;
      })();

export const readPayments: (socialId: string) => Promise<Payment[]> = USE_S3
  ? (socialId) => {
      ensureS3();
      return _readPayments!(socialId);
    }
  : (socialId) => {
      ensureLocal();
      return _readPayments!(socialId);
    };

export const updatePayments = <T>(
  socialId: string,
  mutator: (payments: Payment[]) => T | Promise<T>
): Promise<T> =>
  USE_S3
    ? (() => {
        ensureS3();
        return _updatePayments!(socialId, mutator) as Promise<T>;
      })()
    : (() => {
        ensureLocal();
        return _updatePayments!(socialId, mutator) as Promise<T>;
      })();
