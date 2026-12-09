import { Payment, Social } from '../types.js';

/**
 * Backfill `createdUTC` and `updatedUTC` on entities that lack them.
 * Idempotent — if fields already exist, nothing changes.
 *
 * For `createdUTC` on Payment, falls back to `createdAt`.
 * For `updatedUTC` on both types, falls back to `createdUTC` (or `createdAt` for Payment).
 */
export function migrateTimestamps(socials: Social[], payments: Payment[]): void {
  for (const social of socials) {
    if (!social.createdUTC) {
      social.createdUTC = new Date().toISOString();
    }
    if (!social.updatedUTC) {
      social.updatedUTC = social.createdUTC;
    }
  }

  for (const payment of payments) {
    if (!payment.createdUTC) {
      payment.createdUTC = payment.createdAt;
    }
    if (!payment.updatedUTC) {
      payment.updatedUTC = payment.createdUTC;
    }
    // Backfill version for legacy payments (added for optimistic locking).
    if (payment.version === undefined || payment.version === null) {
      payment.version = 1;
    }
  }
}
