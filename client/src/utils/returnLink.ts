/**
 * Return links: `/register/{socialId}#t={token}` lets a player manage their own registrations.
 * The token is kept in the URL fragment so it is never sent to the server or logged; the page
 * reads it and sends it in the X-Registration-Token header. A copy is remembered in
 * localStorage per social as a convenience — the link itself is the credential.
 * See docs/plan/registration-tokens.md.
 */

const STORAGE_KEY_PREFIX = 'selfRegister_returnToken_';
/** Pre-token storage (payment IDs only). No longer grants anything; cleared on sight. */
const LEGACY_KEY_PREFIX = 'selfRegister_paymentIds_';

const TOKEN_PATTERN = /^[0-9a-f]{64}$/;

export function buildReturnLink(origin: string, socialId: string, token: string): string {
  return `${origin}/register/${socialId}#t=${token}`;
}

/** The token in a URL fragment such as `#t=abc…`, or null. */
export function readTokenFromHash(hash: string): string | null {
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('t');
  return token && TOKEN_PATTERN.test(token) ? token : null;
}

export function loadStoredToken(socialId: string): string | null {
  try {
    localStorage.removeItem(`${LEGACY_KEY_PREFIX}${socialId}`);
    const token = localStorage.getItem(`${STORAGE_KEY_PREFIX}${socialId}`);
    return token && TOKEN_PATTERN.test(token) ? token : null;
  } catch {
    return null;
  }
}

export function storeToken(socialId: string, token: string | null): void {
  try {
    if (token) localStorage.setItem(`${STORAGE_KEY_PREFIX}${socialId}`, token);
    else localStorage.removeItem(`${STORAGE_KEY_PREFIX}${socialId}`);
  } catch {
    // Storage unavailable (private mode): the return link still works.
  }
}
