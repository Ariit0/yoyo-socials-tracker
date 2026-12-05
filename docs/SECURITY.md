# Security

## Overview

The Badminton Social Tracker uses a simple, dual-mode access model:

- **Organiser dashboard** — protected by username/password authentication.
- **Self-registration page** — intentionally public, accessible via a direct link containing the social event ID.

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
7. The token expires after **24 hours**. Each authenticated request extends expiry by another 24 hours (sliding window).
8. Calling `POST /auth/logout` invalidates the token server-side. Logging out from the UI also clears `localStorage`.

### Token Storage

- **Frontend:** `localStorage` (persists across page reloads and browser restarts).
- **Backend:** In-memory `Map` (cleared when the server restarts).

Because tokens are in-memory on the server, a server restart invalidates all active sessions. Users will need to log in again.

### Token Generation

Tokens are generated using `crypto.getRandomValues()` (32 random bytes → 64 hex characters), providing cryptographically strong randomness.

---

## Route Access Matrix

### Protected Routes (authentication required)

These endpoints return `401 Unauthorised` without a valid bearer token. They are managed by the organiser dashboard.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/socials` | List all social events |
| `POST` | `/socials` | Create a new social event |
| `PATCH` | `/socials/:id` | Edit a social event |
| `DELETE` | `/socials/:id` | Delete a social event |
| `PATCH` | `/payments/:id` | Update a payment (toggle paid, change amount, rename) |
| `DELETE` | `/payments/:id` | Delete a payment |
| `POST` | `/socials/:id/payments` | Add attendees to a social event |

### Public Routes (no authentication)

These endpoints are intentionally open. Protection relies on **URL obscurity** — an attacker needs the specific social event ID embedded in the URL.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/socials/:id/public` | View public social event info |
| `POST` | `/socials/:id/register` | Self-register for a social event |

### Unprotected Routes

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Health check / API root |
| `GET` | `/payments` | List all payments across all events |

> **Note:** `GET /payments` is currently unprotected. It returns payment data across all events. Consider adding authentication if this data should be restricted to the organiser only.

---

## Registration Date Enforcement

Both public and protected registration endpoints enforce a date check:

- If the social event's `date` is today or in the past, registration is rejected with a `403 Forbidden` response.
- The frontend `SelfRegisterPage` also checks this client-side and hides the registration form with an error banner when registration is closed.

This prevents late self-registration after an event has occurred.

---

## Deployment Checklist

Before deploying to production:

- [ ] Set `AUTH_USERNAME` and `AUTH_PASSWORD` to strong, unique values.
- [ ] Set `PORT` to the desired port (default: `4000`).
- [ ] Configure `VITE_API_URL` on the frontend to point to the production API base URL.
- [ ] Consider adding authentication to `GET /payments` if payment data should be restricted.
- [ ] Enable HTTPS in your reverse proxy or hosting platform.
- [ ] Restrict CORS origins to your frontend domain (currently allows all origins via `origin: true`).
- [ ] Set up log monitoring for repeated `401` responses (possible credential stuffing).

---

## Threat Model

### What this protects against

- Unauthorised organisers from creating, editing, or deleting social events and payments.
- Late registrations after an event has passed.
- Automated credential guessing (rate limiting is not implemented; see below).

### Known limitations

- **No rate limiting** on the login endpoint. An attacker could brute-force credentials. Consider adding a rate limiter in production (e.g., `@fastify/rate-limit`).
- **No HTTPS enforcement** — the server itself does not redirect HTTP to HTTPS. This should be handled by a reverse proxy (nginx, Caddy, Cloudflare, etc.).
- **CORS allows all origins** (`origin: true`). In production, restrict this to your frontend domain.
- **In-memory token store** means all sessions are invalidated on server restart. For a production deployment with high availability, consider a persistent token store (e.g., Redis).
- **URL obscurity** is the only protection for public registration links. Anyone who guesses or obtains a valid social event ID can register.
