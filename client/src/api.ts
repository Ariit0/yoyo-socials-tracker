import {
  CatalogDrink,
  CreateSocialInput,
  DrinkKind,
  DrinkOrder,
  DrinkOrderStatus,
  MyRegistration,
  SocialDrink,
  Payment,
  PublicSocialInfo,
  ReturnLinkResponse,
  SelfRegisterResponse,
  SocialSummary,
  UpdateSocialInput,
  AuthRole,
  DrinkSocial,
} from './types';

export const API_BASE = import.meta.env.VITE_API_URL || '';

/** "Add to calendar" file for a social's session (public, no auth). */
export function socialEventIcsUrl(socialId: string): string {
  return `${API_BASE}/badminton/socials/${encodeURIComponent(socialId)}/public/event.ics`;
}

/** "Pay for …" reminder file; `owedMinor` is the total still owed, when known. */
export function paymentReminderIcsUrl(socialId: string, owedMinor?: number): string {
  const query = owedMinor != null ? `?owedMinor=${owedMinor}` : '';
  return `${API_BASE}/badminton/socials/${encodeURIComponent(socialId)}/public/payment-reminder.ics${query}`;
}

const TOKEN_KEY = 'auth_token';
/** The API returns a refreshed organiser token here once the current one is over an hour old. */
const REFRESHED_TOKEN_HEADER = 'X-Auth-Token';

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

  // Sliding expiry: keep the fresh token, unless the user logged out meanwhile.
  const refreshed = res.headers.get(REFRESHED_TOKEN_HEADER);
  if (refreshed && token && getAuthToken() === token) setAuthToken(refreshed);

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

/**
 * The signed-in role, read from the token (`<expiry>.<role>.<signature>`). Display only: the
 * server checks the signature and role on every request.
 */
export function getAuthRole(token: string | null = getAuthToken()): AuthRole | null {
  const role = token?.split('.')[1];
  return role === 'admin' || role === 'drinks' ? role : null;
}

export function login(username: string, password: string): Promise<{ token: string; role: AuthRole }> {
  return fetchJson<{ token: string; role: AuthRole }>('/badminton/auth/login', {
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
  payload: { participantName?: string; participantNames?: string[]; amountMinor?: number }
): Promise<{ payments: Payment[]; social: SocialSummary }> {
  return fetchJson<{ payments: Payment[]; social: SocialSummary }>(
    `/badminton/socials/${socialId}/payments`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
}

/** Header carrying a player's return-link token on public routes. */
const REGISTRATION_TOKEN_HEADER = 'X-Registration-Token';

function registrationHeaders(token: string | null | undefined): Record<string, string> {
  return token ? { [REGISTRATION_TOKEN_HEADER]: token } : {};
}

/**
 * Register a name. Without a token the server starts a new registration group and returns
 * its token once; with a token the name joins that group (e.g. a +1).
 */
export function selfRegisterForSocial(
  socialId: string,
  name: string,
  token?: string | null
): Promise<SelfRegisterResponse> {
  return fetchJson<SelfRegisterResponse>(`/badminton/socials/${socialId}/register`, {
    method: 'POST',
    body: JSON.stringify({ name }),
    headers: registrationHeaders(token),
  });
}

/** The registrations a return-link token manages. Rejects (403) if the token is invalid. */
export function getMyRegistration(socialId: string, token: string): Promise<{ payments: MyRegistration[] }> {
  return fetchJson<{ payments: MyRegistration[] }>(`/badminton/socials/${socialId}/registration`, {
    headers: registrationHeaders(token),
  });
}

/** Organiser: issue (or rotate) the return link for an attendee's registration group. */
export function issueReturnLink(socialId: string, paymentId: string): Promise<ReturnLinkResponse> {
  return fetchJson<ReturnLinkResponse>(`/badminton/socials/${socialId}/payments/${paymentId}/return-link`, {
    method: 'POST',
  });
}

export function updatePayment(
  paymentId: string,
  payload: { paid?: boolean; amountMinor?: number; participantName?: string }
): Promise<Payment> {
  return fetchJson<Payment>(`/badminton/payments/${paymentId}`, { method: 'PATCH', body: JSON.stringify(payload) });
}

export function deletePayment(paymentId: string): Promise<{ deleted: boolean; social: SocialSummary }> {
  return fetchJson<{ deleted: boolean; social: SocialSummary }>(`/badminton/payments/${paymentId}`, { method: 'DELETE' });
}

/** Self-unregister. Requires the return-link token of the group the payment belongs to. */
export function deletePaymentFromSocial(
  socialId: string,
  paymentId: string,
  token: string
): Promise<{ deleted: boolean; social: PublicSocialInfo }> {
  return fetchJson<{ deleted: boolean; social: PublicSocialInfo }>(
    `/badminton/socials/${socialId}/payments/${paymentId}`,
    { method: 'DELETE', headers: registrationHeaders(token) }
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

// ---------------------------------------------------------------------------
// Drinks (/badminton/drinks) — see docs/drinks-migration-plan.md
// ---------------------------------------------------------------------------

export interface CreateCatalogDrinkInput {
  name: string;
  priceMinor: number;
  currency?: string; // ISO 4217; server defaults to AUD
  kind?: DrinkKind;
}

/** `deletedUTC` set → soft-delete; `null` → restore. */
export interface UpdateDrinkInput {
  name?: string;
  priceMinor?: number;
  kind?: DrinkKind;
  deletedUTC?: string | null;
}

export interface UpdateCatalogDrinkInput extends UpdateDrinkInput {
  currency?: string;
  isDefault?: boolean;
}

/** Either copy a catalog drink, or a custom drink priced in the social's currency. */
export type CreateMenuDrinkInput =
  | { catalogDrinkId: string }
  | { name: string; priceMinor: number; kind?: DrinkKind };

export interface PlaceOrderInput {
  attendeeId: string; // must be in the caller's registration group
  drinkId: string; // a 'drink' menu item
  toppingIds?: string[]; // 'topping' menu items, each once per drink
  qty: number;
  status: 'tab' | 'unpaid';
  note?: string;
}

const DRINKS = '/badminton/drinks';

// Organiser

/** Socials for the drinks pages (id, name, date, currency); open to the drinks-only login. */
export function listDrinkSocials(): Promise<DrinkSocial[]> {
  return fetchJson<DrinkSocial[]>(`${DRINKS}/socials`);
}

export function listCatalogDrinks(): Promise<CatalogDrink[]> {
  return fetchJson<CatalogDrink[]>(`${DRINKS}/catalog`);
}

export function createCatalogDrink(input: CreateCatalogDrinkInput): Promise<CatalogDrink> {
  return fetchJson<CatalogDrink>(`${DRINKS}/catalog`, { method: 'POST', body: JSON.stringify(input) });
}

export function updateCatalogDrink(id: string, input: UpdateCatalogDrinkInput): Promise<CatalogDrink> {
  return fetchJson<CatalogDrink>(`${DRINKS}/catalog/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function listSocialMenu(socialId: string): Promise<SocialDrink[]> {
  return fetchJson<SocialDrink[]>(`${DRINKS}/socials/${socialId}/menu`);
}

export function addMenuDrink(socialId: string, input: CreateMenuDrinkInput): Promise<SocialDrink> {
  return fetchJson<SocialDrink>(`${DRINKS}/socials/${socialId}/menu`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateMenuDrink(socialId: string, drinkId: string, input: UpdateDrinkInput): Promise<SocialDrink> {
  return fetchJson<SocialDrink>(`${DRINKS}/socials/${socialId}/menu/${drinkId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

/** Copy another social's menu. 409 if this menu isn't empty and `replace` is false. Returns the copies. */
export function copySocialMenu(socialId: string, fromSocialId: string, replace = false): Promise<SocialDrink[]> {
  return fetchJson<SocialDrink[]>(`${DRINKS}/socials/${socialId}/menu/copy`, {
    method: 'POST',
    body: JSON.stringify({ fromSocialId, replace }),
  });
}

export function listSocialOrders(socialId: string): Promise<DrinkOrder[]> {
  return fetchJson<DrinkOrder[]>(`${DRINKS}/socials/${socialId}/orders`);
}

export function updateOrderStatus(socialId: string, orderId: string, status: DrinkOrderStatus): Promise<DrinkOrder> {
  return fetchJson<DrinkOrder>(`${DRINKS}/socials/${socialId}/orders/${orderId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

/** Prep queue: tick a drink off as made (or untick it). Separate from payment status. */
export function setOrderPrepared(socialId: string, orderId: string, prepared: boolean): Promise<DrinkOrder> {
  return fetchJson<DrinkOrder>(`${DRINKS}/socials/${socialId}/orders/${orderId}/prepared`, {
    method: 'PATCH',
    body: JSON.stringify({ prepared }),
  });
}

// Public (players) — order routes need the return-link token

export function getPublicMenu(socialId: string): Promise<SocialDrink[]> {
  return fetchJson<SocialDrink[]>(`${DRINKS}/public/${socialId}/menu`);
}

/** Orders for everyone in the token's registration group. */
export function listMyOrders(socialId: string, token: string): Promise<DrinkOrder[]> {
  return fetchJson<DrinkOrder[]>(`${DRINKS}/public/${socialId}/orders`, { headers: registrationHeaders(token) });
}

export function placeOrder(socialId: string, token: string, input: PlaceOrderInput): Promise<DrinkOrder> {
  return fetchJson<DrinkOrder>(`${DRINKS}/public/${socialId}/orders`, {
    method: 'POST',
    body: JSON.stringify(input),
    headers: registrationHeaders(token),
  });
}

export function cancelMyOrder(socialId: string, token: string, orderId: string): Promise<DrinkOrder> {
  return fetchJson<DrinkOrder>(`${DRINKS}/public/${socialId}/orders/${orderId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'cancelled' }),
    headers: registrationHeaders(token),
  });
}
