# Security

## Overview

The Badminton Social Tracker uses a simple, dual-mode access model:

- **Organiser dashboard** — protected by username/password authentication.
- **Self-registration and drink ordering** — intentionally public, accessible via a direct link containing the social event ID.

This document describes the authentication flow, which routes are protected, and deployment considerations.

---

## Authentication

### Credentials

Credentials are configured via environment variables on the server:

| Variable | Default | Description |
|---|---|---|
| `AUTH_USERNAME` | `admin` | Organiser username |
| `AUTH_PASSWORD` | `admin` | Organiser password |

**Never use the defaults in production.** Set strong, unique values via your deployment platform's environment variable configuration.

### Flow

1. The organiser navigates to the app and sees the login page.
2. They submit their username and password to `POST /auth/login`.
3. The server validates credentials against the environment variables.
4. On success, the server generates a random 64-character hex token and returns it.
5. The frontend stores the token in `localStorage` under the key `auth_token`.
6. Every subsequent API request automatically includes `Authorization: Bearer <token>` (note: the HTTP header name `Authorization` is per the HTTP specification and is not localised).
7. The token expires after **24 hours**. Each request carrying a still-valid token extends expiry by another 24 hours (sliding window). This runs in the app-level `extendTokenExpiry` hook; expired tokens are never revived.
8. Calling `POST /auth/logout` invalidates the token server-side. Logging out from the UI also clears `localStorage`.

### Token Storage

- **Frontend:** `localStorage` (persists across page reloads and browser restarts).
- **Backend:** In-memory `Map` (cleared when the server restarts).

Because tokens are in-memory on the server, a server restart invalidates all active sessions. Users will need to log in again.

### Token Generation

Tokens are generated using `crypto.getRandomValues()` (32 random bytes → 64 hex characters), providing cryptographically strong randomness.

---

## Route Access Matrix

All paths are under `/badminton`. Protected routes use the shared `requireAuth` preHandler (`server/src/routes/auth.ts`) and return `401 { error: 'Authentication required' }` without a valid token.

### Protected Routes (authentication required)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/socials` | List social events |
| `GET` | `/socials/:id` | Get one social event |
| `POST` | `/socials` | Create a social event |
| `PATCH` | `/socials/:id` | Edit, soft-delete or restore a social event |
| `POST` | `/socials/:id/payments` | Add attendees |
| `PATCH` | `/payments/:id` | Update a payment (toggle paid, change amount, rename) |
| `DELETE` | `/payments/:id` | Delete a payment |
| `PATCH` | `/attendances/:paymentId` | Toggle attendance |
| `GET` `POST` | `/drinks/catalog` | Drink catalog |
| `PATCH` | `/drinks/catalog/:id` | Edit / soft-delete a catalog drink |
| `GET` `POST` | `/drinks/socials/:socialId/menu` | A social's drink menu |
| `PATCH` | `/drinks/socials/:socialId/menu/:drinkId` | Edit / soft-delete a menu drink |
| `POST` | `/drinks/socials/:socialId/menu/copy` | Copy a menu between socials |
| `GET` | `/drinks/socials/:socialId/orders` | All drink orders for a social |
| `PATCH` | `/drinks/socials/:socialId/orders/:orderId` | Change an order's status |

### Public Routes (no authentication)

These endpoints are intentionally open. Protection relies on **URL obscurity** — the social event ID, and for some routes an attendee's payment ID (which the public social page lists).

| Method | Endpoint | Description | Guard |
|---|---|---|---|
| `GET` | `/socials/:id/public` | View public social info | Social must exist and not be deleted |
| `POST` | `/socials/:id/register` | Self-register | Closes after the social's date |
| `DELETE` | `/socials/:socialId/payments/:paymentId` | Remove your own registration | Needs the payment ID |
| `GET` | `/drinks/public/:socialId/menu` | View the drink menu | — |
| `GET` | `/drinks/public/:socialId/orders?attendeeId=` | View one attendee's orders | Filtered to that attendee |
| `POST` | `/drinks/public/:socialId/orders` | Place a drink order | Attendee must be a non-waitlisted payment on the social; closes after the social's date; `attendeeName` set server-side |
| `PATCH` | `/drinks/public/:socialId/orders/:orderId` | Cancel your own order | Only `cancelled`, only the order's own `attendeeId` (else 404), only open orders, closes after the social's date |

### Unprotected Routes

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | API root |
| `GET` | `/ping` | Health check |
| `POST` | `/auth/login`, `/auth/logout` | Authentication |
| `GET` | `/payments` | List all payments across all events — **known issue**, see below |

## Registration Date Enforcement

Self-registration and public drink ordering/cancelling enforce the same date check (`getTodayInTimezone` in `server/src/utils/date.ts`):

- If the social's `date` is **strictly before** today in the social's timezone, the request is rejected with `403 Forbidden`. Same-day registration and ordering are allowed.
- Organisers can still add attendees and settle drink orders after the date.
- The frontend `SelfRegisterPage` also checks this client-side and hides the registration form with an error banner when registration is closed.

This prevents late self-registration or ordering after an event has occurred.

---

## Deployment Checklist

Before deploying to production:

- [ ] Set `AUTH_USERNAME` and `AUTH_PASSWORD` to strong, unique values.
- [ ] Set `PORT` to the desired port (default: `4000`).
- [ ] Configure `VITE_API_URL` on the frontend to point to the production API base URL.
- [ ] Add authentication to `GET /payments` (see Known Issues).
- [ ] Enable HTTPS in your reverse proxy or hosting platform.
- [ ] Restrict CORS origins to your frontend domain (currently allows all origins via `origin: true`).
- [ ] Set up log monitoring for repeated `401` responses (possible credential stuffing).

---

## Threat Model

### What this protects against

- Unauthorised organisers from creating, editing, or deleting social events, payments, attendance and drinks data.
- Players ordering as someone else's name (names come from the payment record) or changing other players' orders.
- Late registrations after an event has passed.
- Automated credential guessing (rate limiting is not implemented; see below).

### Known limitations

- **No rate limiting** on the login endpoint. An attacker could brute-force credentials. Consider adding a rate limiter in production (e.g., `@fastify/rate-limit`).
- **No HTTPS enforcement** — the server itself does not redirect HTTP to HTTPS. This should be handled by a reverse proxy (nginx, Caddy, Cloudflare, etc.).
- **CORS allows all origins** (`origin: true`). In production, restrict this to your frontend domain.
- **In-memory token store** means all sessions are invalidated on server restart. For a production deployment with high availability, consider a persistent token store (e.g., Redis).
- **URL obscurity** is the only protection for public registration links. Anyone who guesses or obtains a valid social event ID can register.

### Known issues

- **`GET /payments` is unauthenticated.** It returns payment data for every event.
- **Self-unregister leaks the full summary.** `DELETE /socials/:socialId/payments/:paymentId` (public) returns the full `SocialSummary` — every attendee's amount and paid status — instead of `PublicSocialInfo`, although the client types the response as `PublicSocialInfo`.
- **Payment IDs are public.** The public social page lists attendee IDs, so anyone with the social link can unregister another attendee or cancel their open drink orders. This is the same URL-obscurity trade-off as registration.

### Fixed (2026-12-13)

- Five mutation routes (`PATCH /socials/:id`, `POST /socials/:id/payments`, `PATCH` and `DELETE /payments/:id`, `PATCH /attendances/:paymentId`) accepted requests without a token (`1777bed`). The first drinks admin routes called `verifyAuth` without checking its result (`07f626a`).
- The sliding-window expiry hook was scoped to the auth plugin, so sessions hard-expired 24h after login (`8a9f95d`).
