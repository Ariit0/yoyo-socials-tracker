import crypto from 'node:crypto';
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

const VALID_USERNAME = process.env.AUTH_USERNAME || 'admin';
const VALID_PASSWORD = process.env.AUTH_PASSWORD || 'admin';

/**
 * Stateless signed tokens: `<expiresAtMs>.<hmac>`. Any Lambda instance can verify one, so
 * concurrent instances (which share no memory) all accept the same login. The HMAC key is
 * derived from the admin credentials, so changing the password signs everyone out.
 */
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
/** Sliding window: a token older than this gets a fresh one back in the X-Auth-Token header. */
const REFRESH_AFTER_MS = 60 * 60 * 1000; // 1 hour
export const REFRESHED_TOKEN_HEADER = 'x-auth-token';

async function signingKey(): Promise<Buffer> {
  const { username, password } = await loadCredentials();
  return crypto.createHash('sha256').update(`yoyo-auth-token\0${username}\0${password}`).digest();
}

function sign(key: Buffer, expiresAt: number): string {
  return crypto.createHmac('sha256', key).update(`v1.${expiresAt}`).digest('base64url');
}

async function issueToken(): Promise<string> {
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  return `${expiresAt}.${sign(await signingKey(), expiresAt)}`;
}

/** The token's expiry (ms) if its signature is valid and it hasn't expired, else null. */
async function tokenExpiry(token: string): Promise<number | null> {
  const match = /^(\d{1,15})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return null;
  const expiresAt = Number(match[1]);
  if (expiresAt < Date.now()) return null;
  const expected = Buffer.from(sign(await signingKey(), expiresAt));
  const given = Buffer.from(match[2]);
  return crypto.timingSafeEqual(expected, given) ? expiresAt : null;
}

function bearerToken(request: FastifyRequest): string | null {
  const authHeader = request.headers.authorization;
  return authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
}

// Lazy-loaded credentials (Secrets Manager on Lambda, env vars locally)
let cachedCredentials: { username: string; password: string } | null = null;
let credentialsPromise: Promise<{ username: string; password: string }> | null = null;

async function loadCredentials(): Promise<{ username: string; password: string }> {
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
      return { username: VALID_USERNAME, password: VALID_PASSWORD };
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
      const creds = JSON.parse(response.SecretString);
      cachedCredentials = creds;
      return creds;
    } catch (error) {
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

    if (username !== creds.username || password !== creds.password) {
      return reply.code(401).send({ error: 'Invalid credentials' });
    }

    reply.send({ token: await issueToken() });
  });

  // Tokens are stateless: logging out is the client discarding its token.
  f.post('/logout', async (_request: FastifyRequest, reply: FastifyReply) => {
    reply.send({ loggedOut: true });
  });
}

/**
 * App-level onRequest hook: sliding expiry. A valid token issued over an hour ago gets a
 * fresh 24h token back in the X-Auth-Token response header, which the client stores.
 * Must be registered on the root instance (see index.ts). Expired tokens are never revived.
 */
export async function extendTokenExpiry(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = bearerToken(request);
  if (!token) return;
  const expiresAt = await tokenExpiry(token);
  if (expiresAt !== null && expiresAt - Date.now() < TOKEN_TTL_MS - REFRESH_AFTER_MS) {
    reply.header(REFRESHED_TOKEN_HEADER, await issueToken());
  }
}

export async function verifyAuth(request: FastifyRequest): Promise<boolean> {
  const token = bearerToken(request);
  return token !== null && (await tokenExpiry(token)) !== null;
}

/** Fastify preHandler: 401 unless the request carries a valid bearer token. */
export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!(await verifyAuth(request))) {
    return reply.code(401).send({ error: 'Authentication required' });
  }
}
