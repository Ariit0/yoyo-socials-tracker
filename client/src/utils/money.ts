/**
 * All money is integer minor units + an ISO 4217 currency: drinks, social costs and payments.
 * Socials are AUD-only for now (no currency picker yet), but amounts always carry a currency.
 */

const DEFAULT_LOCALE = 'en-AU';

/** Currency of socials created before `currency` existed, and of new socials (no picker yet). */
export const DEFAULT_CURRENCY = 'AUD';

/** Number of minor-unit digits for a currency: 2 for AUD, 0 for JPY, 3 for KWD. */
export function currencyExponent(currency: string): number {
  return new Intl.NumberFormat(DEFAULT_LOCALE, { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits ?? 2;
}

/** Format integer minor units for display, e.g. (650, 'AUD') → "$6.50". */
export function formatMinor(minor: number, currency: string, locale = DEFAULT_LOCALE): string {
  const exponent = currencyExponent(currency);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  }).format(minor / 10 ** exponent);
}

/** Minor units → the editable major-unit string, e.g. (650, 'AUD') → "6.50". */
export function minorToInput(minor: number, currency: string): string {
  const exponent = currencyExponent(currency);
  if (exponent === 0) return String(minor);
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 10 ** exponent);
  const frac = String(abs % 10 ** exponent).padStart(exponent, '0');
  return `${minor < 0 ? '-' : ''}${whole}.${frac}`;
}

/**
 * A number typed in major units (e.g. a number input's 32.5) -> integer minor units, rounded
 * to the currency's precision. Negative or non-finite input gives 0.
 */
export function majorToMinor(major: number, currency: string): number {
  if (!Number.isFinite(major) || major <= 0) return 0;
  return Math.round(major * 10 ** currencyExponent(currency));
}

/**
 * Parse a typed price ("6.5", "$6.50", "6") into non-negative integer minor units, without
 * floating-point arithmetic. Returns null if invalid or more precise than the currency allows.
 */
export function parseMajorToMinor(input: string, currency: string): number | null {
  const exponent = currencyExponent(currency);
  const cleaned = input.trim().replace(/^\$/, '').replace(/,/g, '');
  const match = /^(\d+)(?:\.(\d*))?$/.exec(cleaned);
  if (!match) return null;
  const [, whole, frac = ''] = match;
  if (frac.length > exponent) return null;
  const minor = Number(whole) * 10 ** exponent + Number(frac.padEnd(exponent, '0') || '0');
  return Number.isSafeInteger(minor) ? minor : null;
}
