# Backend Architecture

## Overview

The backend is a lightweight Node.js API server built with **Fastify** and **TypeScript**. It exposes REST endpoints for managing badminton social sessions, payments, attendance and drinks, backed by JSON storage (S3 in production, local files in development). The server is intentionally simple — no database server, no ORM, no migration scripts (data-shape changes migrate on read) — making it easy to deploy and maintain for a personal/small-team tool. It runs as an AWS Lambda behind API Gateway in production (`lambda.ts`) and as a plain Node server locally (`index.ts`).

## Technology Choices

| Layer | Choice | Rationale |
|---|---|---|
| Framework | [Fastify](https://fastify.dev) | High performance, built-in schema validation via plugins, clean plugin-based routing. Chosen over Express for faster startup and lower memory footprint. |
| Language | TypeScript | Type safety across the entire stack; server and client share type definitions (Social, Payment, PricingMode). |
| Storage | JSON files (local `data/`) / JSON objects (S3) | Zero database dependencies. The data model is small and read-heavy with occasional writes. See [Storage Architecture](storage.md). |
| Build tool | `tsx` (dev) + `tsc` (prod) | `tsx` enables hot-reload during development without a full bundler. Production builds use `tsc` for strict compilation, then run plain Node.js. |
| UUIDs | `uuid` package | Simple, RFC-4122 compliant IDs for social sessions and payments. |
| CORS | `@fastify/cors` | Minimal configuration (`origin: true`) for local development; can be locked down per environment. |
| Typing | No type casts | Route request types come from Fastify route generics; see [BACKEND_STANDARDS → No Type Casts](../standards/BACKEND_STANDARDS.md#no-type-casts). |

## Project Structure

```
server/
├── src/
│   ├── index.ts              # App factory (createApp), route registration, local server entry
│   ├── lambda.ts             # AWS Lambda handler wrapping the app
│   ├── types.ts              # Shared TypeScript types (duplicated on the client)
│   ├── store/
│   │   ├── index.ts          # Backend dispatcher: S3 (USE_S3=true) or local JSON
│   │   └── store-migrate.ts  # Read-time migrations (timestamps, paidAt → paidUTC)
│   ├── store.ts              # Local JSON backend (project-root data/)
│   ├── store-s3.ts           # S3 backend
│   ├── store-dynamodb.ts     # Partial DynamoDB prototype — not wired in
│   ├── routes/
│   │   ├── auth.ts           # Login/logout, token store, requireAuth, extendTokenExpiry
│   │   ├── ping.ts           # Health check
│   │   ├── socials.ts        # Social CRUD, attendees, public info, self-registration
│   │   ├── payments.ts       # Payment listing, update, delete
│   │   ├── attendance.ts     # Attendance toggle
│   │   └── drinks.ts         # Drinks module: catalog, menus, orders
│   └── utils/
│       ├── costCalculator.ts     # Cost splitting, charge calculation, summaries
│       ├── currency.ts           # Currency defaults and validation (drinks)
│       ├── date.ts               # getTodayInTimezone (registration/ordering cutoff)
│       ├── ics.ts                # iCalendar (.ics) files: session event, payment reminder
│       ├── drinkOrderStatus.ts   # Drink order status transition rules
│       └── registrationToken.ts  # Return-link tokens: generate, hash, find group, strip from responses
└── package.json

data/                         # Project root — local dev data (gitignored)
```

## Data Store

See **[Storage Architecture](../architecture/storage.md)** for the full storage design, concurrency model, and migration plan.

### Quick Summary

| Layer | Choice | Rationale |
|-------|--------|-----------|
| **Dev storage** | JSON files (`data/`) | Zero setup, hot-reload friendly |
| **Prod storage** | S3 JSON objects | Zero external DB, cheap at this scale |
| **Store interface** | Abstract (`store/index.ts`) | Backend-agnostic — routes never know which backend is used |
| **Target storage** | DynamoDB (planned) | ACID writes, atomic updates, scales to multi-account |

### Concurrency

A write queue serializes mutations within a single process. For cross-process safety, `Payment.version` enables optimistic locking in `updateStore` — if concurrent mutations are detected, the operation retries automatically (up to 3 attempts). See [Storage Architecture](../architecture/storage.md) for full details.

## API Routes

All routes are prefixed with `/badminton`. Full spec: [`docs/api/openapi.yaml`](../api/openapi.yaml). **Auth** = requires a bearer token via the shared `requireAuth` preHandler.

### Auth (`/auth`) and health (`/ping`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/login` | — | Exchange username/password for a bearer token. |
| `POST` | `/auth/logout` | — | Invalidate the presented token. |
| `GET` | `/ping` | — | Health check. |

### Socials (`/socials`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/socials` | ✓ | List socials (excluding soft-deleted) with full summaries. |
| `GET` | `/socials/:id` | ✓ | One social with its summary. |
| `POST` | `/socials` | ✓ | Create a social, optionally with initial attendees. |
| `PATCH` | `/socials/:id` | ✓ | Update details, or soft-delete/restore via `deletedUTC`. |
| `POST` | `/socials/:id/payments` | ✓ | Add attendees. |
| `GET` | `/socials/:id/public` | — | Public info (no amounts). |
| `GET` | `/socials/:id/public/event.ics` | — | The session as an iCalendar file (`text/calendar`, inline, UTC times); 404 without start/end times. |
| `GET` | `/socials/:id/public/payment-reminder.ics` | — | "Pay for …" reminder file with an alert; optional `?owedMinor=` total. No private link in it. |
| `POST` | `/socials/:id/register` | token* | Self-registration (creates payments; closes after the social's date). Issues a return-link token, or joins the group of the token sent. |
| `GET` | `/socials/:id/registration` | token | The token's registration group. |
| `DELETE` | `/socials/:socialId/payments/:paymentId` | token | Self-unregister; the token's group must contain the payment. Returns `PublicSocialInfo`. |
| `POST` | `/socials/:socialId/payments/:paymentId/return-link` | ✓ | Issue or rotate an attendee's return link. |

*token* = the player's return-link token in `X-Registration-Token` (`utils/registrationToken.ts`); *token\** = optional. See `docs/architecture/security.md`.

### Payments (`/payments`) and attendance (`/attendances`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/payments` | ✓ | List payments (`?socialId=`, `?paid=`). |
| `PATCH` | `/payments/:id` | ✓ | Update `paid`, amount or participant name. |
| `DELETE` | `/payments/:id` | ✓ | Delete a payment. |
| `PATCH` | `/attendances/:paymentId` | ✓ | Mark attended / not attended. |

### Drinks (`/drinks`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` / `POST` | `/drinks/catalog` | ✓ | List / create catalog drinks. |
| `PATCH` | `/drinks/catalog/:id` | ✓ | Update, soft-delete or restore a catalog drink. |
| `GET` / `POST` | `/drinks/socials/:socialId/menu` | ✓ | A social's menu / add a catalog or custom drink. |
| `PATCH` | `/drinks/socials/:socialId/menu/:drinkId` | ✓ | Update, soft-delete or restore a menu drink. |
| `POST` | `/drinks/socials/:socialId/menu/copy` | ✓ | Copy another social's menu. |
| `GET` | `/drinks/socials/:socialId/orders` | ✓ | All orders for a social. |
| `PATCH` | `/drinks/socials/:socialId/orders/:orderId` | ✓ | Change order status (transition rules apply). |
| `GET` | `/drinks/public/:socialId/menu` | — | Public menu. |
| `GET` / `POST` | `/drinks/public/:socialId/orders` | — | An attendee's own orders / place an order. |
| `PATCH` | `/drinks/public/:socialId/orders/:orderId` | — | Cancel your own order. |

Design, statuses and currency rules: [`docs/drinks-migration-plan.md`](../drinks-migration-plan.md).

### Response Enrichment

The `GET /socials` endpoint returns `SocialSummary` objects, not raw `Social` records. Each summary is built by `buildSocialSummary()` which:

- Computes court cost (`courtCostPerHourMinor × durationHours`)
- Computes tube cost (`tubesCostPerSessionMinor × tubesUsed`)
- Computes total cost and per-person charge based on pricing mode
- Aggregates payments to calculate collected/outstanding amounts
- For fixed pricing, estimates projected revenue and potential profit

This **server-side enrichment** means the frontend receives a fully computed response, avoiding redundant calculations on every render.

## Cost Calculator (`utils/costCalculator.ts`)

A pure-function module with no side effects. Key functions:

| Function | Purpose |
|---|---|
| `resolvePricingMode(social)` | Determines whether to use `'distributed'` or `'fixed'` pricing, with fallback logic for legacy records. |
| `calculateCourtCost(social)` | `courtCostPerHourMinor × durationHours`, rounded to a minor unit. All money is integer minor units. |
| `calculateTubesCost(social)` | `tubesCostPerSessionMinor × tubesUsed`, rounded to a minor unit. |
| `calculateTotalCost(social)` | Sum of court + tube costs. |
| `calculateChargePerPerson(social)` | Fixed: `fixedPriceMinor`. Distributed: total cost ÷ active participants, each share rounded to the nearest minor unit. |
| `buildSocialSummary(social, payments)` | Assembles a full `SocialSummary` with all computed fields. |
| `syncUnpaidDistributedPayments(social, payments)` | When pricing mode changes from fixed to distributed, adjusts unpaid payment amounts to match the new per-person charge. |

### Design Decision: Pure Functions

The cost calculator contains no I/O or state mutations. This makes it:

- **Testable** — Pure functions can be unit-tested in isolation.
- **Reusable** — Both the route handlers and any future batch jobs can import the same logic.
- **Predictable** — No hidden side effects or shared mutable state.

## Server Entry Point (`index.ts`)

`createApp()` builds the Fastify instance; `index.ts` listens on `PORT` when run directly, and `lambda.ts` wraps the same app for AWS Lambda.

```ts
const app = fastify();
app.register(cors, { origin: true });
app.addHook('onRequest', extendTokenExpiry); // app level: slides token expiry on every request
app.register(authRouter, { prefix: '/badminton/auth' });
app.register(socialRouter, { prefix: '/badminton/socials' });
// … payments, attendances, drinks, ping
```

Fastify's plugin system (`register`) provides namespace isolation — each route file gets its own `FastifyInstance`. **Hooks added inside a plugin only run for that plugin's routes**, so app-wide hooks (like `extendTokenExpiry`) must be added on the root instance.

## Type Definitions (`types.ts`)

Types are defined once on the server and duplicated on the client (`client/src/types.ts`):

- **`Social`**, **`Payment`**, **`Attendance`**, **`SocialSummary`**, **`StoreData`** — core entities.
- **`PricingMode`**: `'distributed'` (split costs evenly) or `'fixed'` (set price per person).
- **`CatalogDrink`**, **`SocialDrink`**, **`DrinkOrder`**, **`DrinkKind`**, **`DrinkOrderStatus`** — drinks module.

## Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4000` | HTTP port when running `index.ts` locally. |
| `USE_S3` | unset | `true` selects the S3 backend; otherwise local JSON files in `data/`. |
| `S3_BUCKET_NAME` | — | Data bucket (required when `USE_S3=true`). |
| `REGION` | `ap-southeast-2` | AWS region for S3 / Secrets Manager. |
| `AUTH_USERNAME` / `AUTH_PASSWORD` | `admin` / `admin` | Local organiser credentials. Never use the defaults in production. |
| `ADMIN_SECRET_NAME` | — | Secrets Manager secret holding credentials (Lambda). |
| `DYNAMODB_TABLE_NAME` | — | Used only by the unwired DynamoDB prototype. |

## Deployment

The Terraform configuration in `infrastructure/terraform/` provides a blueprint for cloud deployment. The default configuration provisions an S3 bucket for data persistence. Optional resources for DynamoDB (key-value) and RDS PostgreSQL (relational) are commented out and can be enabled when the data model outgrows a file store.
