# Backend Standards

## Table of Contents

1. [Entity Lifecycle Timestamps](#entity-lifecycle-timestamps)
2. [Type Definitions](#type-definitions)
3. [Route Patterns](#route-patterns)
4. [Store Patterns](#store-patterns)
5. [Error Handling](#error-handling)

---

## Entity Lifecycle Timestamps

### Rule

**Every entity must track when it was created and when it was last updated.**

All entity interfaces must include:

| Field | Type | Description |
|-------|------|-------------|
| `createdUTC` | `string` | ISO 8601 timestamp (e.g. `'2026-12-08T12:00:00.000Z'`) set once at creation. Never mutated. |
| `updatedUTC` | `string` | ISO 8601 timestamp set at creation **and** every subsequent update. Always reflects the latest mutation time. |

### Why

- Enables audit trails and debugging (e.g. "when was this social last modified?").
- Supports future features like change detection, conflict resolution, and sync logic.
- Provides a consistent basis for sorting and filtering by recency.

### How

1. **At creation:** Set both `createdUTC` and `updatedUTC` to `new Date().toISOString()`.
2. **At update:** Update only `updatedUTC` to `new Date().toISOString()`. Never touch `createdUTC`.
3. **Migration:** When reading existing entities that lack these fields, derive `createdUTC` from `createdAt` (if available) or use a sensible fallback.

### Example

```ts
const now = new Date().toISOString();

// Create
const social: Social = {
  id: uuidv4(),
  name: 'Morning Badminton',
  date: '2026-12-08',
  courtCostPerHour: 40,
  tubesCostPerSession: 15,
  tubesUsed: 2,
  durationHours: 2,
  pricingMode: 'distributed',
  createdUTC: now,
  updatedUTC: now,
};

// Update (partial)
const updated: Social = {
  ...existing,
  name: data.name,
  courtCostPerHour: data.courtCostPerHour ?? existing.courtCostPerHour,
  // pricingMode, fixedPrice, etc. — preserved from existing
  updatedUTC: new Date().toISOString(), // only this changes
};
```

### Applies To

- `Social` — every social session
- `Payment` — every payment record

---

## Type Definitions

Types are defined once in `server/src/types.ts` and duplicated on the client.

- Use `interface` over `type` for entity shapes.
- Use `type` only for union/discriminated types (e.g. `PricingMode`).
- All fields should be documented with inline comments.
- Optional fields use `?` — never `| undefined` unless the field is a discriminated union member.

---

## Route Patterns

### Auth

- All admin routes require a bearer token via `preHandler: requireAuth`.
- Public routes (`/:id/public`, `/:id/register`) are unauthenticated.
- Auth is in-memory (Map) — server restart invalidates all sessions.

### Naming

- Route files: `server/src/routes/<domain>.ts` (e.g. `socials.ts`, `payments.ts`).
- Handler functions: use Fastify's inline async `(request, reply) => {}` pattern.
- Body/query interfaces: `interface XxxBody`, `interface XxxQuery`.

### Response Format

- Success: `{ data }` or direct entity/summary.
- Errors: `{ error: string }` with appropriate HTTP status code.
- Use `reply.code(N).send(...)` consistently.

---

## Store Patterns

### Write Queue

All mutations go through a write queue to prevent race conditions. Never write directly to disk.

### Two-Level Store

- `updateStore()` — reads/writes both socials and payments (used for social-level mutations).
- `updatePayments(socialId, mutator)` — reads/writes only one social's payments (used for payment-level mutations).

### Idempotency

- The store does not enforce idempotency. Route handlers should avoid duplicate operations.
- UUIDs (`uuidv4()`) are used for all entity IDs.

---

## Error Handling

- Duplicate attendee names → HTTP 409 with message `"X is already registered for this social"`.
- Missing entity → HTTP 404 with `{ error: 'Entity not found' }`.
- Invalid input → HTTP 400 with `{ error: 'Description of what went wrong' }`.
- Auth failure → HTTP 401 with `{ error: 'Authentication required' }`.
- Registration closed → HTTP 403 with `{ error: 'Registration is closed...' }`.
