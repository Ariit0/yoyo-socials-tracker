import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

const VALID_USERNAME = process.env.AUTH_USERNAME || 'admin';
const VALID_PASSWORD = process.env.AUTH_PASSWORD || 'admin';

// Simple in-memory token store (cleared on restart)
const activeTokens = new Map<string, { expiresAt: number }>();

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function generateToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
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

export default async function authPlugin(f: FastifyInstance) {
  f.post('/login', async (request: FastifyRequest, reply: FastifyReply) => {
    const { username, password } = request.body as { username?: string; password?: string };

    if (username !== VALID_USERNAME || password !== VALID_PASSWORD) {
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

  // Extend token expiry on authenticated requests
  f.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const authHeader = request.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7);
      const entry = activeTokens.get(token);
      if (entry) {
        entry.expiresAt = Date.now() + TOKEN_TTL_MS;
      }
    }
  });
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
