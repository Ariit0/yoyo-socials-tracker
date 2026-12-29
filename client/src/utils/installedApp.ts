/**
 * The app installed on a home screen (public/manifest.json). It always launches at `/start`,
 * which sends organisers to their dashboard and players to the last session they opened.
 *
 * On iPhone the installed app has its own storage, separate from Safari's, and links open in
 * Safari. So a player can also paste their session link into the app (OpenSessionLink).
 */

const LAST_SESSION_KEY = 'lastPlayerSession';

/** Whether this page is running as the installed app rather than in a browser tab. */
export function isInstalledApp(): boolean {
  if (window.matchMedia('(display-mode: standalone)').matches) return true;
  // Older iOS versions only report it here.
  return 'standalone' in navigator && navigator.standalone === true;
}

export function loadLastSession(): string | null {
  try {
    return localStorage.getItem(LAST_SESSION_KEY);
  } catch {
    return null;
  }
}

export function saveLastSession(socialId: string): void {
  try {
    localStorage.setItem(LAST_SESSION_KEY, socialId);
  } catch {
    // Storage unavailable: the app opens on the login page, where a link can be pasted.
  }
}

/** URL.canParse is missing on older iPhones (before iOS 17). */
function parseUrl(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

/**
 * The in-app path for a pasted signup or return link, or null if it isn't one. Finds the link
 * inside a longer message, and ignores links to other sites.
 */
export function sessionPathFromLink(text: string, origin: string): string | null {
  for (const candidate of text.match(/https?:\/\/\S+/g) ?? []) {
    const url = parseUrl(candidate.replace(/[)\]>.,;!?'"]+$/, ''));
    if (url?.origin === origin && /^\/register\/[^/]+\/?$/.test(url.pathname)) return url.pathname + url.hash;
  }
  return null;
}
