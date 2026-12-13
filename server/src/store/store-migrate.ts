import { Payment, Social } from '../types.js';

/**
 * Backfill `createdUTC` and `updatedUTC` on entities that lack them.
 * Idempotent — if fields already exist, nothing changes.
 *
 * For `createdUTC` on Payment, falls back to `createdAt`.
 * For `updatedUTC` on both types, falls back to `createdUTC` (or `createdAt` for Payment).
 * Renames legacy Payment `paidAt` to `paidUTC` (renamed in f6aa23a).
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
    // Rename legacy paidAt → paidUTC (never overwrites an existing paidUTC).
    const legacy = payment as Payment & { paidAt?: string };
    if (legacy.paidAt !== undefined) {
      if (!payment.paidUTC) payment.paidUTC = legacy.paidAt;
      delete legacy.paidAt;
    }
    // Backfill version for legacy payments (added for optimistic locking).
    if (payment.version === undefined || payment.version === null) {
      payment.version = 1;
    }
  }
}
