import { DrinkOrder, Payment, Social } from '../types.js';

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
    const legacy: Payment & { paidAt?: string } = payment;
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

/**
 * Backfill `toppings: []` on drink orders placed before toppings were add-ons (each order was
 * a single menu item, toppings included). Idempotent.
 */
export function migrateDrinkOrders(orders: DrinkOrder[]): DrinkOrder[] {
  for (const order of orders) {
    if (!Array.isArray(order.toppings)) order.toppings = [];
  }
  return orders;
}

/** Pre-currency money fields: float dollars (AUD, rounded to cents). */
interface LegacySocialMoney {
  courtCostPerHour?: number;
  tubesCostPerSession?: number;
  fixedPrice?: number;
}
interface LegacyPaymentMoney {
  amount?: number;
}

/** Float dollars -> integer cents. Legacy values were already rounded to 2 decimal places. */
function dollarsToCents(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : 0;
}

/**
 * Convert social cost money from float dollars to integer minor units: `courtCostPerHour`,
 * `tubesCostPerSession`, `fixedPrice` and `Payment.amount` become the `…Minor` fields and the
 * old keys are removed. Legacy money was always AUD (no UI ever set another currency), so it
 * converts at 100 minor units per dollar. Idempotent; the record is rewritten on its next write.
 */
export function migrateMoney(socials: Social[], payments: Payment[]): void {
  for (const social of socials) {
    const legacy: Social & LegacySocialMoney = social;
    if (legacy.courtCostPerHourMinor === undefined) {
      legacy.courtCostPerHourMinor = dollarsToCents(legacy.courtCostPerHour);
    }
    if (legacy.tubesCostPerSessionMinor === undefined) {
      legacy.tubesCostPerSessionMinor = dollarsToCents(legacy.tubesCostPerSession);
    }
    if (legacy.fixedPriceMinor === undefined && legacy.fixedPrice !== undefined) {
      legacy.fixedPriceMinor = dollarsToCents(legacy.fixedPrice);
    }
    delete legacy.courtCostPerHour;
    delete legacy.tubesCostPerSession;
    delete legacy.fixedPrice;
  }
  for (const payment of payments) {
    const legacy: Payment & LegacyPaymentMoney = payment;
    if (legacy.amountMinor === undefined) {
      legacy.amountMinor = dollarsToCents(legacy.amount);
    }
    delete legacy.amount;
  }
}
