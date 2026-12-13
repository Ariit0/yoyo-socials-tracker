# Security

## Overview

The Badminton Social Tracker uses a simple, dual-mode access model:

- **Organiser dashboard** — protected by username/password authentication.
- **Self-registration and drink ordering** — intentionally public, accessible via a direct link containing the social event ID. Changing a registration or ordering drinks needs that player's private **return link** (see below).

This document describes the authentication flow, which routes are protected, and deployment considerations.

---

## Authentication

### Credentials

Credentials are configured via environment variables on the server:

| Variable | Default | Description |
|---|---|---|
| `AUTH_USERNAME` | `admin` | Organiser (admin) username |
| `AUTH_PASSWORD` | `admin` | Organiser (admin) password |
| `DRINKS_USERNAME` | `drinks` | Drinks-only username (local dev only) |
| `DRINKS_PASSWORD` | `drinks` | Drinks-only password (local dev only) |

On Lambda all of these come from the Secrets Manager secret `yoyo-admin-credentials-{env}` (`username`, `password`, `drinksUsername`, `drinksPassword`; Terraform generates both passwords, `secrets.tf`). A secret without the drinks fields disables the drinks login. If the secret can't be read, the server falls back to the admin env vars/defaults with the drinks login disabled.

### Roles (interim, until multi-account)

| Role | Login | Can use |
|---|---|---|
| `admin` | `username` / `password` | Everything |
| `drinks` | `drinksUsername` / `drinksPassword` | Organiser drinks routes only (catalog, menus, orders, prep, `GET /drinks/socials`); everything else is `403` |

The role is part of the signed token, so it can't be changed client-side. The UI also limits a drinks login to the Drinks section, but the server is what enforces it.

**Never use the defaults in production.** Set strong, unique values via your deployment platform's environment variable configuration.

### Flow

1. The organiser navigates to the app and sees the login page.
2. They submit their username and password to `POST /auth/login`.
3. The server checks the admin credentials, then the drinks-only ones.
4. On success, the server returns a signed token and the role (see [Token Format](#token-format) and [Roles](#roles-interim-until-multi-account)).
5. The frontend stores the token in `localStorage` under the key `auth_token`.
6. Every subsequent API request automatically includes `Authorization: Bearer <token>` (note: the HTTP header name `Authorization` is per the HTTP specification and is not localised).
7. The token expires after **24 hours**. Sliding window: once a still-valid token is over an hour old, the response carries a fresh 24-hour token in the `X-Auth-Token` header (app-level `extendTokenExpiry` hook) and the client stores it. Expired tokens are never revived.
8. Logging out clears the token from `localStorage`. Tokens are stateless, so `POST /auth/logout` can't revoke one server-side; a copied token stays valid until it expires (changing either password revokes all tokens).

### Token Storage

- **Frontend:** `localStorage` (persists across page reloads and browser restarts).
- **Backend:** nothing stored. Tokens verify by signature, so every Lambda instance accepts them, and restarts or cold starts don't sign anyone out. (Tokens used to live in an in-memory `Map`; concurrent Lambda instances didn't share it, so parallel requests failed with 401.)

### Token Format

`<expiresAtMs>.<role>.<signature>`: the signature is HMAC-SHA256 over `v2.<expiresAtMs>.<role>`, base64url. The HMAC key is SHA-256 of both logins' usernames and passwords (Secrets Manager on Lambda), so changing either password invalidates every token. Signatures are compared in constant time. Tokens from before roles (`<expiresAtMs>.<signature>`) are rejected, so everyone signs in again once.

---

## Route Access Matrix

All paths are under `/badminton`. Admin routes use the shared `requireAuth` preHandler (`server/src/routes/auth.ts`): `401 { error: 'Authentication required' }` without a valid token, `403` for a drinks-only login. Organiser drinks routes (`/drinks/…` below) use `requireDrinksAccess`, which accepts either login.

### Protected Routes (authentication required)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/socials` | List social events |
| `GET` | `/payments` | List payments across all events |
| `GET` | `/socials/:id` | Get one social event |
| `POST` | `/socials` | Create a social event |
| `PATCH` | `/socials/:id` | Edit, soft-delete or restore a social event |
| `POST` | `/socials/:id/payments` | Add attendees |
| `PATCH` | `/payments/:id` | Update a payment (toggle paid, change amount, rename) |
| `DELETE` | `/payments/:id` | Delete a payment |
| `PATCH` | `/attendances/:paymentId` | Toggle attendance |
| `GET` | `/drinks/socials` | Socials for the drinks pages (id, name, date, currency and a counts-only drinks summary) |
| `GET` `POST` | `/drinks/catalog` | Drink catalog |
| `PATCH` | `/drinks/catalog/:id` | Edit / soft-delete a catalog drink |
| `GET` `POST` | `/drinks/socials/:socialId/menu` | A social's drink menu |
| `PATCH` | `/drinks/socials/:socialId/menu/:drinkId` | Edit / soft-delete a menu drink |
| `POST` | `/drinks/socials/:socialId/menu/copy` | Copy a menu between socials |
| `GET` | `/drinks/socials/:socialId/orders` | All drink orders for a social |
| `PATCH` | `/drinks/socials/:socialId/orders/:orderId` | Change an order's status |
| `POST` | `/socials/:socialId/payments/:paymentId/return-link` | Issue or rotate an attendee's return link |

### Public Routes (no authentication)

These endpoints need no organiser login. Viewing and registering rely on **URL obscurity** (the social event ID). Anything that acts on a particular player needs their **registration token** in the `X-Registration-Token` header (see [Return links](#return-links-registration-tokens)); a missing or wrong token gets `403 { error: 'Invalid registration token' }`.

| Method | Endpoint | Description | Guard |
|---|---|---|---|
| `GET` | `/socials/:id/public` | View public social info | Social must exist and not be deleted |
| `POST` | `/socials/:id/register` | Self-register | Closes after the social's date. No token: starts a new group and returns its token once. Valid token: joins that group (+1s). Invalid token: 403 |
| `GET` | `/socials/:id/registration` | List your own registrations | Token required; returns `id`, `name`, `waitlistPosition`, `amountMinor`, `paid` for the token's group only (the public page never shows amounts) |
| `DELETE` | `/socials/:socialId/payments/:paymentId` | Remove your own registration | Token required and its group must contain the payment; returns `PublicSocialInfo` only |
| `GET` | `/drinks/public/:socialId/menu` | View the drink menu | — |
| `GET` | `/drinks/public/:socialId/orders` | View your group's orders | Token required; orders of everyone in the group |
| `POST` | `/drinks/public/:socialId/orders` | Place a drink order | Token required; `attendeeId` must be in the token's group and non-waitlisted; closes after the social's date; `attendeeName` set server-side |
| `PATCH` | `/drinks/public/:socialId/orders/:orderId` | Cancel your own order | Token required; only `cancelled`, only the group's orders (else 404), only open orders, closes after the social's date |

### Unprotected Routes

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | API root |
| `GET` | `/ping` | Health check |
| `POST` | `/auth/login`, `/auth/logout` | Authentication |

## Return Links (Registration Tokens)

Design: `docs/plan/registration-tokens.md`. Code: `server/src/utils/registrationToken.ts`, `client/src/utils/returnLink.ts`.

- **Two links.** The signup link `/register/{socialId}` is public and shareable. The private return link `/register/{socialId}#t={token}` manages one person's registrations.
- **Groups.** Registering without a token creates a group and returns a 256-bit random token once. Names registered with that token (+1s) join the group. The token authorises actions for every payment in its group, and nothing else.
- **Only the hash is stored.** Each payment in the group stores `registrationTokenHash` (SHA-256); comparison is constant-time. An app-level `preSerialization` hook strips `registrationTokenHash` from every JSON response.
- **The token stays out of logs.** It lives in the URL fragment, which browsers never send to the server; the page moves it into `localStorage` (per social), strips it from the address bar, and sends it as a header.
- **Organiser fallback.** For attendees the organiser added or players who lost their link, the organiser issues a new link, which rotates the token for the whole group (old links stop working).
- **Legacy payments** (created before return links) have no hash, so public actions on them are refused until the organiser issues a link.

A return link is a bearer credential: anyone it's forwarded to can act for that group. The page warns players not to share it.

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
- [ ] Enable HTTPS in your reverse proxy or hosting platform.
- [ ] Restrict CORS origins to your frontend domain (currently allows all origins via `origin: true`).
- [ ] Set up log monitoring for repeated `401` responses (possible credential stuffing).

---

## Threat Model

### What this protects against

- Unauthorised organisers from creating, editing, or deleting social events, payments, attendance and drinks data.
- Players unregistering someone else, ordering on someone else's tab, or seeing or cancelling other players' orders (return-link tokens; names come from the payment record).
- Late registrations after an event has passed.
- Automated credential guessing (rate limiting is not implemented; see below).

### Known limitations

- **No rate limiting** on the login endpoint. An attacker could brute-force credentials. Consider adding a rate limiter in production (e.g., `@fastify/rate-limit`).
- **No HTTPS enforcement** — the server itself does not redirect HTTP to HTTPS. This should be handled by a reverse proxy (nginx, Caddy, Cloudflare, etc.).
- **CORS allows all origins** (`origin: true`). In production, restrict this to your frontend domain.
- **In-memory token store** means all sessions are invalidated on server restart. For a production deployment with high availability, consider a persistent token store (e.g., Redis).
- **URL obscurity** is the only protection for public registration links. Anyone who guesses or obtains a valid social event ID can register.
- **Return links are bearer credentials.** Anyone holding one can act for that registration group until the organiser rotates it. Tokens don't expire, but the date cutoffs end self-service changes once the social has passed.
- **Attendee names and paid status are public** to anyone with the signup link. Return links protect actions, not visibility.

### Fixed (2026-12-13)

- Public self-unregister and drink ordering/cancelling were authorised by payment ID alone, and the public social page lists every payment ID, so anyone with the signup link could unregister other players or order on their tab. These now need the player's return-link token.

- `GET /payments` returned payment data for every event without a token; it now requires auth.
- Public self-unregister returned the full `SocialSummary` (every attendee's amount and paid status); it now returns `PublicSocialInfo`, and also rejects soft-deleted socials.

- Five mutation routes (`PATCH /socials/:id`, `POST /socials/:id/payments`, `PATCH` and `DELETE /payments/:id`, `PATCH /attendances/:paymentId`) accepted requests without a token (`1777bed`). The first drinks admin routes called `verifyAuth` without checking its result (`07f626a`).
- The sliding-window expiry hook was scoped to the auth plugin, so sessions hard-expired 24h after login (`8a9f95d`).
