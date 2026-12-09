import {
  CreateSocialInput,
  Payment,
  PublicSocialInfo,
  SocialSummary,
  UpdateSocialInput,
} from './types';

export const API_BASE = import.meta.env.VITE_API_URL || '';

const TOKEN_KEY = 'auth_token';

// ---------------------------------------------------------------------------
// Auth-expired flag — set by fetchJson on 401, cleared on re-login
// ---------------------------------------------------------------------------
let _authExpired = false;

/** Whether the last API call returned 401 (token expired or invalid). */
export function isAuthExpired(): boolean {
  return _authExpired;
}

/** Clear the auth-expired flag after the user re-authenticates. */
export function clearAuthExpired(): void {
  _authExpired = false;
}

// Public endpoints that should not trigger auth-expired on 401
const PUBLIC_PATHS = [
  '/badminton/auth/login',
  '/badminton/auth/verify',
  '/badminton/ping',
  '/',
];

function isPublicPath(url: string): boolean {
  return PUBLIC_PATHS.some((p) => url === p || url.startsWith(p + '/'));
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {};
  if (init?.body !== undefined && init?.body !== '') {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${url}`, {
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> || {}) },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');

    // Detect 401 on non-public endpoints → set auth-expired flag
    if (res.status === 401 && !isPublicPath(url)) {
      _authExpired = true;
    }

    if (text) {
      try {
        const parsed = JSON.parse(text) as { error?: string };
        if (parsed.error) throw new Error(parsed.error);
      } catch (e) {
        if (e instanceof Error && e.message && !text.startsWith('{')) throw e;
      }
    }
    throw new Error(text || `HTTP ${res.status}`);
  }

  return res.json();
}

export function login(username: string, password: string): Promise<{ token: string }> {
  return fetchJson<{ token: string }>('/badminton/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function logout(): Promise<{ loggedOut: boolean }> {
  return fetchJson<{ loggedOut: boolean }>('/badminton/auth/logout', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function listSocials(): Promise<SocialSummary[]> {
  return fetchJson<SocialSummary[]>('/badminton/socials');
}

export function getPublicSocial(socialId: string): Promise<PublicSocialInfo> {
  return fetchJson<PublicSocialInfo>(`/badminton/socials/${socialId}/public`);
}

export function createSocial(payload: CreateSocialInput): Promise<SocialSummary> {
  return fetchJson<SocialSummary>('/badminton/socials', { method: 'POST', body: JSON.stringify(payload) });
}

export function updateSocial(id: string, payload: UpdateSocialInput): Promise<SocialSummary> {
  return fetchJson<SocialSummary>(`/badminton/socials/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
}

export function softDeleteSocial(id: string, deletedUTC: string | null): Promise<{ deleted: boolean }> {
  return fetchJson<{ deleted: boolean }>(`/badminton/socials/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ deletedUTC }),
  });
}

export function addPayments(
  socialId: string,
  payload: { participantName?: string; participantNames?: string[]; amount?: number }
): Promise<{ payments: Payment[]; social: SocialSummary }> {
  return fetchJson<{ payments: Payment[]; social: SocialSummary }>(
    `/badminton/socials/${socialId}/payments`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
}

export function selfRegisterForSocial(
  socialId: string,
  name: string
): Promise<{ payment: Payment; social: PublicSocialInfo }> {
  return fetchJson<{ payment: Payment; social: PublicSocialInfo }>(
    `/badminton/socials/${socialId}/register`,
    { method: 'POST', body: JSON.stringify({ name }) }
  );
}

export function updatePayment(
  paymentId: string,
  payload: { paid?: boolean; amount?: number; participantName?: string }
): Promise<Payment> {
  return fetchJson<Payment>(`/badminton/payments/${paymentId}`, { method: 'PATCH', body: JSON.stringify(payload) });
}

export function deletePayment(paymentId: string): Promise<{ deleted: boolean; social: SocialSummary }> {
  return fetchJson<{ deleted: boolean; social: SocialSummary }>(`/badminton/payments/${paymentId}`, { method: 'DELETE' });
}

export function deletePaymentFromSocial(
  socialId: string,
  paymentId: string
): Promise<{ deleted: boolean; social: PublicSocialInfo }> {
  return fetchJson<{ deleted: boolean; social: PublicSocialInfo }>(
    `/badminton/socials/${socialId}/payments/${paymentId}`,
    { method: 'DELETE' }
  );
}

export function toggleAttendance(
  paymentId: string,
  attended: boolean
): Promise<{ paymentId: string; attended: boolean; updatedUTC: string }> {
  return fetchJson<{ paymentId: string; attended: boolean; updatedUTC: string }>(
    `/badminton/attendances/${paymentId}`,
    { method: 'PATCH', body: JSON.stringify({ attended }) }
  );
}
