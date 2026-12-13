import crypto from 'node:crypto';
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

const VALID_USERNAME = process.env.AUTH_USERNAME || 'admin';
const VALID_PASSWORD = process.env.AUTH_PASSWORD || 'admin';
/** Local development defaults for the drinks-only login (production reads Secrets Manager). */
const LOCAL_DRINKS_USERNAME = process.env.DRINKS_USERNAME || 'drinks';
const LOCAL_DRINKS_PASSWORD = process.env.DRINKS_PASSWORD || 'drinks';

/**
 * Who a login is: `admin` can do everything; `drinks` can only use the drinks API (catalog,
 * menus, orders, prep, and the drinks socials list). Interim until multi-account support.
 */
export type AuthRole = 'admin' | 'drinks';

function isAuthRole(value: unknown): value is AuthRole {
  return value === 'admin' || value === 'drinks';
}

/**
 * Stateless signed tokens: `<expiresAtMs>.<role>.<hmac>`. Any Lambda instance can verify one,
 * so concurrent instances (which share no memory) all accept the same login. The HMAC key is
 * derived from all the credentials, so changing either password signs everyone out.
 */
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
/** Sliding window: a token older than this gets a fresh one back in the X-Auth-Token header. */
const REFRESH_AFTER_MS = 60 * 60 * 1000; // 1 hour
export const REFRESHED_TOKEN_HEADER = 'x-auth-token';

interface Credentials {
  username: string;
  password: string;
  /** The drinks-only login; absent = disabled. */
  drinks?: { username: string; password: string };
}

async function signingKey(): Promise<Buffer> {
  const { username, password, drinks } = await loadCredentials();
  return crypto
    .createHash('sha256')
    .update(`yoyo-auth-token\0${username}\0${password}\0${drinks?.username ?? ''}\0${drinks?.password ?? ''}`)
    .digest();
}

function sign(key: Buffer, expiresAt: number, role: AuthRole): string {
  return crypto.createHmac('sha256', key).update(`v2.${expiresAt}.${role}`).digest('base64url');
}

async function issueToken(role: AuthRole): Promise<string> {
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  return `${expiresAt}.${role}.${sign(await signingKey(), expiresAt, role)}`;
}

interface TokenClaims {
  expiresAt: number;
  role: AuthRole;
}

/** The token's claims if its signature is valid and it hasn't expired, else null. */
async function verifyToken(token: string): Promise<TokenClaims | null> {
  const match = /^(\d{1,15})\.([a-z]+)\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match || !isAuthRole(match[2])) return null;
  const expiresAt = Number(match[1]);
  const role = match[2];
  if (expiresAt < Date.now()) return null;
  const expected = Buffer.from(sign(await signingKey(), expiresAt, role));
  const given = Buffer.from(match[3]);
  return crypto.timingSafeEqual(expected, given) ? { expiresAt, role } : null;
}

function bearerToken(request: FastifyRequest): string | null {
  const authHeader = request.headers.authorization;
  return authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
}

/** Parse the Secrets Manager JSON: `{ username, password, drinksUsername?, drinksPassword? }`. */
function parseSecret(json: string): Credentials | null {
  const value: unknown = JSON.parse(json);
  if (typeof value !== 'object' || value === null) return null;
  const field = (key: string): string | undefined => {
    const v: unknown = Reflect.get(value, key);
    return typeof v === 'string' && v !== '' ? v : undefined;
  };
  const username = field('username');
  const password = field('password');
  if (!username || !password) return null;
  const drinksUsername = field('drinksUsername');
  const drinksPassword = field('drinksPassword');
  return {
    username,
    password,
    drinks: drinksUsername && drinksPassword ? { username: drinksUsername, password: drinksPassword } : undefined,
  };
}

// Lazy-loaded credentials (Secrets Manager on Lambda, env vars locally)
let cachedCredentials: Credentials | null = null;
let credentialsPromise: Promise<Credentials> | null = null;

async function loadCredentials(): Promise<Credentials> {
  if (cachedCredentials) {
    return cachedCredentials;
  }

  if (credentialsPromise) {
    return credentialsPromise;
  }

  credentialsPromise = (async () => {
    const secretName = process.env.ADMIN_SECRET_NAME;

    if (!secretName) {
      // Local development: use env vars
      return {
        username: VALID_USERNAME,
        password: VALID_PASSWORD,
        drinks: { username: LOCAL_DRINKS_USERNAME, password: LOCAL_DRINKS_PASSWORD },
      };
    }

    // Lazy-load AWS SDK to avoid cold-start credential chain hangs
    const sdk = await import('@aws-sdk/client-secrets-manager');
    const { SecretsManagerClient, GetSecretValueCommand } = sdk;
    const client = new SecretsManagerClient();
    const command = new GetSecretValueCommand({ SecretId: secretName });

    try {
      const response = await client.send(command);
      if (!response.SecretString) {
        throw new Error('Secret string not found');
      }
      const creds = parseSecret(response.SecretString);
      if (!creds) throw new Error('Secret is missing username or password');
      cachedCredentials = creds;
      return creds;
    } catch (error) {
      // The drinks login stays disabled on this fallback.
      console.warn('Failed to load credentials from Secrets Manager, falling back to env vars', error);
      return { username: VALID_USERNAME, password: VALID_PASSWORD };
    }
  })();

  return credentialsPromise;
}

export default async function authPlugin(f: FastifyInstance) {
  f.post<{ Body: { username?: string; password?: string } | undefined }>('/login', async (request, reply) => {
    const { username, password } = request.body ?? {};
    const creds = await loadCredentials();

    let role: AuthRole | null = null;
    if (username === creds.username && password === creds.password) role = 'admin';
    else if (creds.drinks && username === creds.drinks.username && password === creds.drinks.password) role = 'drinks';

    if (!role) {
      return reply.code(401).send({ error: 'Invalid credentials' });
    }

    reply.send({ token: await issueToken(role), role });
  });

  // Tokens are stateless: logging out is the client discarding its token.
  f.post('/logout', async (_request: FastifyRequest, reply: FastifyReply) => {
    reply.send({ loggedOut: true });
  });
}

/**
 * App-level onRequest hook: sliding expiry. A valid token issued over an hour ago gets a
 * fresh 24h token (same role) back in the X-Auth-Token response header, which the client
 * stores. Must be registered on the root instance (see index.ts). Expired tokens are never revived.
 */
export async function extendTokenExpiry(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = bearerToken(request);
  if (!token) return;
  const claims = await verifyToken(token);
  if (claims && claims.expiresAt - Date.now() < TOKEN_TTL_MS - REFRESH_AFTER_MS) {
    reply.header(REFRESHED_TOKEN_HEADER, await issueToken(claims.role));
  }
}

/** The caller's role, or null without a valid token. */
export async function authRole(request: FastifyRequest): Promise<AuthRole | null> {
  const token = bearerToken(request);
  return token ? (await verifyToken(token))?.role ?? null : null;
}

/** Fastify preHandler for admin routes: 401 without a valid token, 403 for a drinks-only login. */
export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const role = await authRole(request);
  if (!role) return reply.code(401).send({ error: 'Authentication required' });
  if (role !== 'admin') return reply.code(403).send({ error: 'This login can only manage drinks' });
}

/** Fastify preHandler for organiser drinks routes: any valid login (admin or drinks). */
export async function requireDrinksAccess(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!(await authRole(request))) {
    return reply.code(401).send({ error: 'Authentication required' });
  }
}
