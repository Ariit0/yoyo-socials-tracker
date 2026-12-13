import { Social } from '../types.js';

/** Currency assumed for socials created before `Social.currency` existed. */
export const DEFAULT_CURRENCY = 'AUD';

/** Type guard: true if `value` looks like an ISO 4217 code (three uppercase letters). */
export function isCurrencyCode(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z]{3}$/.test(value);
}

/** The social's currency, falling back to DEFAULT_CURRENCY for legacy socials. */
export function socialCurrency(social: Pick<Social, 'currency'>): string {
  return social.currency ?? DEFAULT_CURRENCY;
}

/** True if `value` is a valid amount in integer minor units (e.g. cents for AUD). */
export function isValidMinorAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}
