import {
  CreateSocialInput,
  Payment,
  PublicSocialInfo,
  SocialSummary,
  UpdateSocialInput,
} from './types';

export const API_BASE = import.meta.env.VITE_API_URL || '';

export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, init);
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

function jsonRequest(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export function listSocials(): Promise<SocialSummary[]> {
  return fetchJson<SocialSummary[]>('/socials');
}

export function getPublicSocial(socialId: string): Promise<PublicSocialInfo> {
  return fetchJson<PublicSocialInfo>(`/socials/${socialId}/public`);
}

export function createSocial(payload: CreateSocialInput): Promise<SocialSummary> {
  return fetchJson<SocialSummary>('/socials', jsonRequest('POST', payload));
}

export function updateSocial(id: string, payload: UpdateSocialInput): Promise<SocialSummary> {
  return fetchJson<SocialSummary>(`/socials/${id}`, jsonRequest('PATCH', payload));
}

export function deleteSocial(id: string): Promise<{ deleted: boolean }> {
  return fetchJson<{ deleted: boolean }>(`/socials/${id}`, { method: 'DELETE' });
}

export function addPayments(
  socialId: string,
  payload: { participantName?: string; participantNames?: string[]; amount?: number }
): Promise<{ payments: Payment[]; social: SocialSummary }> {
  return fetchJson<{ payments: Payment[]; social: SocialSummary }>(
    `/socials/${socialId}/payments`,
    jsonRequest('POST', payload)
  );
}

export function selfRegisterForSocial(
  socialId: string,
  name: string
): Promise<{ payment: Payment; social: PublicSocialInfo }> {
  return fetchJson<{ payment: Payment; social: PublicSocialInfo }>(
    `/socials/${socialId}/register`,
    jsonRequest('POST', { name })
  );
}

export function updatePayment(
  paymentId: string,
  payload: { paid?: boolean; amount?: number; participantName?: string }
): Promise<Payment> {
  return fetchJson<Payment>(`/payments/${paymentId}`, jsonRequest('PATCH', payload));
}

export function deletePayment(paymentId: string): Promise<{ deleted: boolean }> {
  return fetchJson<{ deleted: boolean }>(`/payments/${paymentId}`, { method: 'DELETE' });
}

export function deletePaymentFromSocial(
  socialId: string,
  paymentId: string
): Promise<{ deleted: boolean; social: PublicSocialInfo }> {
  return fetchJson<{ deleted: boolean; social: PublicSocialInfo }>(
    `/socials/${socialId}/payments/${paymentId}`,
    { method: 'DELETE' }
  );
}
