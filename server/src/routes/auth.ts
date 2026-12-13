import crypto from 'node:crypto';
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

const VALID_USERNAME = process.env.AUTH_USERNAME || 'admin';
const VALID_PASSWORD = process.env.AUTH_PASSWORD || 'admin';

// Simple in-memory token store (cleared on restart)
const activeTokens = new Map<string, { expiresAt: number }>();

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function generateToken(): string {
  const bytes = crypto.randomBytes(32);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function cleanupTokens(): void {
  const now = Date.now();
  for (const [token, data] of activeTokens.entries()) {
    if (data.expiresAt < now) {
      activeTokens.delete(token);
    }
  }
}

// Clean up expired tokens every 5 minutes
setInterval(cleanupTokens, 5 * 60 * 1000);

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
  f.post('/login', async (request: FastifyRequest, reply: FastifyReply) => {
    const { username, password } = request.body as { username?: string; password?: string };
    const creds = await loadCredentials();

    if (username !== creds.username || password !== creds.password) {
      return reply.code(401).send({ error: 'Invalid credentials' });
    }

    const token = generateToken();
    activeTokens.set(token, { expiresAt: Date.now() + TOKEN_TTL_MS });

    reply.send({ token });
  });

  f.post('/logout', async (request: FastifyRequest, reply: FastifyReply) => {
    const authHeader = request.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      activeTokens.delete(authHeader.slice(7));
    }
    reply.send({ loggedOut: true });
  });
}

/**
 * App-level onRequest hook: slide a valid token's expiry forward on every request.
 * Must be registered on the root instance (see index.ts) — a hook added inside a
 * plugin only runs for that plugin's routes. Expired tokens are never revived.
 */
export async function extendTokenExpiry(request: FastifyRequest): Promise<void> {
  const authHeader = request.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return;
  const entry = activeTokens.get(authHeader.slice(7));
  if (entry && entry.expiresAt >= Date.now()) {
    entry.expiresAt = Date.now() + TOKEN_TTL_MS;
  }
}

export function verifyAuth(request: FastifyRequest): boolean {
  const authHeader = request.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7);
  const entry = activeTokens.get(token);
  if (!entry || entry.expiresAt < Date.now()) {
    activeTokens.delete(token);
    return false;
  }
  return true;
}

/** Fastify preHandler: 401 unless the request carries a valid bearer token. */
export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!verifyAuth(request)) {
    return reply.code(401).send({ error: 'Authentication required' });
  }
}
