# Backend Architecture

## Overview

The backend is a lightweight Node.js API server built with **Fastify** and **TypeScript**. It exposes REST endpoints for managing badminton social sessions and payments, backed by a file-based JSON store. The server is intentionally simple — no database server, no ORM, no migrations — making it trivial to deploy and maintain for a personal/small-team tool.

## Technology Choices

| Layer | Choice | Rationale |
|---|---|---|
| Framework | [Fastify](https://fastify.dev) | High performance, built-in schema validation via plugins, clean plugin-based routing. Chosen over Express for faster startup and lower memory footprint. |
| Language | TypeScript | Type safety across the entire stack; server and client share type definitions (Social, Payment, PricingMode). |
| Storage | JSON file (`data/store.json`) | Zero external dependencies. The data model is small (two arrays) and the usage pattern is read-heavy with occasional writes — a single file is sufficient. |
| Build tool | `tsx` (dev) + `tsc` (prod) | `tsx` enables hot-reload during development without a full bundler. Production builds use `tsc` for strict compilation, then run plain Node.js. |
| UUIDs | `uuid` package | Simple, RFC-4122 compliant IDs for social sessions and payments. |
| CORS | `@fastify/cors` | Minimal configuration (`origin: true`) for local development; can be locked down per environment. |

## Project Structure

```
server/
├── src/
│   ├── index.ts              # Server entry point, middleware, route registration
│   ├── store.ts              # JSON file persistence layer with write queue
│   ├── types.ts              # Shared TypeScript types
│   ├── routes/
│   │   ├── socials.ts        # Social CRUD, payments, self-registration
│   │   └── payments.ts       # Payment listing and update endpoints
│   └── utils/
│       └── costCalculator.ts # Cost splitting, charge calculation, summaries
├── data/                     # Local data directory (gitignored)
│   └── store.json
└── package.json
```

## Data Store

### Location and Format

The store lives at `data/store.json` (relative to the project root). Its path is configurable via the `DATA_FILE` environment variable, defaulting to `server/data/store.json` when running from the compiled output.

```jsonc
{
  "socials": [ /* Social[] */ ],
  "payments": [ /* Payment[] */ ]
}
```

### Concurrency Safety

A **write queue** serializes all mutations through a promise chain:

```ts
let writeQueue: Promise<void> = Promise.resolve();

function updateStore(updater: (data: StoreData) => StoreData) {
  writeQueue = writeQueue.then(() => {
    const data = readStoreSync();
    const updated = updater(data);
    return fs.writeFile(filePath, JSON.stringify(updated, null, 2));
  });
  return writeQueue;
}
```

This prevents race conditions when multiple requests arrive simultaneously. Reads (`readStore()`) are non-blocking and return the latest successfully written data.

### Design Decision: File-Based Store

A JSON file was chosen over a relational database or NoSQL service because:

1. **Simplicity** — The data model is two flat arrays with no complex relationships or queries.
2. **Portability** — The entire dataset is a single file that can be backed up, shared, or version-controlled.
3. **Zero infrastructure** — No database server to provision, configure, or scale.
4. **Sufficient scale** — Even with hundreds of social sessions, the file remains small and fast to read.

For future growth, the Terraform configuration includes optional DynamoDB and RDS resources (`infrastructure/terraform/`). A migration path exists but has not been needed.

## API Routes

### Socials (`/socials`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/socials` | List all socials with full summaries (costs, payments, balances). |
| `POST` | `/socials` | Create a new social session, optionally with initial payments. |
| `PATCH` | `/socials/:id` | Update session details (costs, pricing mode, note). |
| `DELETE` | `/socials/:id` | Delete a session and its associated payments. |
| `POST` | `/socials/:id/payments` | Add one or more participant payments. |
| `GET` | `/socials/:id/public` | Public info (name, date, cost) without sensitive data. |
| `POST` | `/socials/:id/register` | Self-registration for a session (creates a payment record). |

### Payments (`/payments`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/payments` | List payments with optional `?socialId=` and `?paid=true|false` filters. Returns enriched records with social name. |
| `PATCH` | `/payments/:id` | Update payment status (`paid`), amount, or participant name. |
| `DELETE` | `/payments/:id` | Delete a payment record. |

### Response Enrichment

The `GET /socials` endpoint returns `SocialSummary` objects, not raw `Social` records. Each summary is built by `buildSocialSummary()` which:

- Computes court cost (`courtCostPerHour × durationHours`)
- Computes tube cost (`tubesCostPerSession × tubesUsed`)
- Computes total cost and per-person charge based on pricing mode
- Aggregates payments to calculate collected/outstanding amounts
- For fixed pricing, estimates projected revenue and potential profit

This **server-side enrichment** means the frontend receives a fully computed response, avoiding redundant calculations on every render.

## Cost Calculator (`utils/costCalculator.ts`)

A pure-function module with no side effects. Key functions:

| Function | Purpose |
|---|---|
| `roundCurrency(value)` | Rounds to 2 decimal places using `Number.EPSILON` to avoid floating-point drift. |
| `resolvePricingMode(social)` | Determines whether to use `'distributed'` or `'fixed'` pricing, with fallback logic for legacy records. |
| `calculateCourtCost(social)` | `courtCostPerHour × durationHours`, rounded. |
| `calculateTubesCost(social)` | `tubesCostPerSession × tubesUsed`, rounded. |
| `calculateTotalCost(social)` | Sum of court + tube costs. |
| `calculateChargePerPerson(social)` | For distributed mode: total cost ÷ count of unique participants. |
| `buildSocialSummary(social, payments)` | Assembles a full `SocialSummary` with all computed fields. |
| `syncUnpaidDistributedPayments(social, payments)` | When pricing mode changes from fixed to distributed, adjusts unpaid payment amounts to match the new per-person charge. |

### Design Decision: Pure Functions

The cost calculator contains no I/O or state mutations. This makes it:

- **Testable** — Pure functions can be unit-tested in isolation.
- **Reusable** — Both the route handlers and any future batch jobs can import the same logic.
- **Predictable** — No hidden side effects or shared mutable state.

## Server Entry Point (`index.ts`)

The entry point follows a minimal pattern:

```ts
const app = fastify();
app.register(cors, { origin: true });
app.register(socialRouter, { prefix: '/socials' });
app.register(paymentRouter, { prefix: '/payments' });
app.listen({ port: PORT });
```

Fastify's plugin system (`register`) provides automatic namespace isolation — each route file gets its own `FastifyInstance` with its own decorators and hooks if needed. The port defaults to `4000` and is configurable via the `PORT` environment variable.

## Type Definitions (`types.ts`)

Types are defined once on the server and duplicated on the client. The current types:

- **`PricingMode`**: `'distributed'` (split costs evenly) or `'fixed'` (set price per person).
- **`Social`**: Session metadata including costs, duration, pricing mode, and optional fixed price.
- **`Payment`**: Individual participant payment with status tracking.
- **`SocialSummary`**: Enriched `Social` with computed financial fields and the full payments array.

## Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4000` | HTTP server port. |
| `DATA_FILE` | `server/data/store.json` | Path to the JSON store file. |

## Deployment

The Terraform configuration in `infrastructure/terraform/` provides a blueprint for cloud deployment. The default configuration provisions an S3 bucket for data persistence. Optional resources for DynamoDB (key-value) and RDS PostgreSQL (relational) are commented out and can be enabled when the data model outgrows a file store.
