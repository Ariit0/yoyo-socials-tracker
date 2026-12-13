import crypto from 'node:crypto';
import { FastifyRequest } from 'fastify';
import { Payment } from '../types.js';

/** Request header carrying a player's return-link token (see docs/plan/registration-tokens.md). */
export const REGISTRATION_TOKEN_HEADER = 'x-registration-token';

/** Payment field holding the token hash. Never sent to clients — see stripSecretFields. */
const SECRET_FIELD = 'registrationTokenHash';

/** SHA-256 hex of a token. A plain hash is enough: tokens are 256-bit random, not passwords. */
export function hashRegistrationToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** A new random token (shown to the player once) and the hash to store on their payments. */
export function generateRegistrationToken(): { token: string; hash: string } {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, hash: hashRegistrationToken(token) };
}

/** Constant-time comparison of two hex hashes. */
function hashesMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  return bufA.length === bufB.length && bufA.length > 0 && crypto.timingSafeEqual(bufA, bufB);
}

/** The token from the request header, or null if absent or malformed. */
export function readRegistrationToken(request: Pick<FastifyRequest, 'headers'>): string | null {
  const value = request.headers[REGISTRATION_TOKEN_HEADER];
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value) ? value : null;
}

/**
 * The payments (from one social) whose token hash matches the request's token — the
 * player's registration group. Empty if there is no token, it is invalid, or nothing matches.
 * Legacy payments without a hash never match.
 */
export function findTokenGroup(payments: Payment[], request: Pick<FastifyRequest, 'headers'>): Payment[] {
  const token = readRegistrationToken(request);
  if (!token) return [];
  const hash = hashRegistrationToken(token);
  return payments.filter((p) => p.registrationTokenHash !== undefined && hashesMatch(p.registrationTokenHash, hash));
}

/** Deep copy of a JSON-like value with every `registrationTokenHash` key removed. */
export function stripSecretFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSecretFields);
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      if (key !== SECRET_FIELD) out[key] = stripSecretFields(child);
    }
    return out;
  }
  return value;
}
