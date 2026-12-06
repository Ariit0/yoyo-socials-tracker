import {
  CreateSocialInput,
  Payment,
  PublicSocialInfo,
  SocialSummary,
  UpdateSocialInput,
} from './types';

export const API_BASE = import.meta.env.VITE_API_URL || '';

const TOKEN_KEY = 'auth_token';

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
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${url}`, {
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> || {}) },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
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

export function deleteSocial(id: string): Promise<{ deleted: boolean }> {
  return fetchJson<{ deleted: boolean }>(`/badminton/socials/${id}`, { method: 'DELETE' });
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

export function deletePayment(paymentId: string): Promise<{ deleted: boolean }> {
  return fetchJson<{ deleted: boolean }>(`/badminton/payments/${paymentId}`, { method: 'DELETE' });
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
