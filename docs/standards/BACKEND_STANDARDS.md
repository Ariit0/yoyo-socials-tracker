# Backend Standards

## Table of Contents

1. [Entity Lifecycle Timestamps](#entity-lifecycle-timestamps)
2. [Type Definitions](#type-definitions)
3. [Route Patterns](#route-patterns)
   - [Auth](#auth)
   - [Naming](#naming)
   - [Response Format](#response-format)
   - [Soft-Delete](#soft-delete)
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

## UTC Suffix Naming Convention

### Rule

**Field names ending in `UTC` denote ISO 8601 datetime string values.**

Any field whose name ends with the `UTC` suffix (e.g. `createdUTC`, `updatedUTC`, `deletedUTC`, `paidUTC`) represents an ISO 8601 datetime string in UTC timezone, formatted as `'2026-12-08T12:00:00.000Z'`.

This convention applies project-wide (both server and client code). It signals to readers that:
- The value is a full ISO 8601 datetime string (not a date-only `YYYY-MM-DD`).
- The timezone is UTC — no conversion is needed.
- The field should be set via `new Date().toISOString()`.

### Examples

| Field | Meaning |
|-------|---------|
| `createdUTC` | Entity creation timestamp |
| `updatedUTC` | Last modification timestamp |
| `deletedUTC` | Soft-delete timestamp (null = active) |
| `paidUTC` | Payment completion timestamp |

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
  courtCostPerHourMinor: 4000,
  tubesCostPerSessionMinor: 1500,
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
  courtCostPerHourMinor: data.courtCostPerHourMinor ?? existing.courtCostPerHourMinor,
  // pricingMode, fixedPriceMinor, etc. — preserved from existing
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

### No Type Casts

**Avoid type assertions (`value as T`). Never use `as any`.**

A cast tells the compiler to stop checking, so it hides exactly the bugs types are meant to catch (e.g. a request body that is `undefined` at runtime). Prefer, in order:

| Instead of | Use |
|------------|-----|
| `request.body as Body`, `({} as Body)` | Fastify route generics (`f.post<{ Body: Body }>(…)`) and an annotation: `const body: Partial<Body> = request.body ?? {};` |
| `preHandler: requireAuth as any` | Declare the route generic explicitly so Fastify doesn't infer it from the preHandler |
| `list.includes(value as T)` | A type guard: `function isT(v: unknown): v is T { return list.some((x) => x === v); }` |
| `JSON.parse(raw) as T` / `err as X` | `unknown` plus narrowing (`typeof`, `in`, `instanceof`, or a guard) |
| `obj as T` to pick a shape | An annotation (`const x: T = obj`) or `satisfies T` |

- `as const` is allowed — it's a const assertion, not a cast.
- If a cast is truly unavoidable (e.g. an untyped third-party API), keep it in one small helper with a comment explaining why.
- Existing casts are legacy: remove them when touching the surrounding code.

---

## Route Patterns

### Auth

- All admin routes require a bearer token via `preHandler: requireAuth`.
- Public routes (`/:id/public`, `/:id/register`, `/drinks/public/*`, …) need no organiser login.
- A public route that acts on a particular player must check their return-link token with `findTokenGroup` (`utils/registrationToken.ts`) and return 403 `Invalid registration token` otherwise — never trust a payment ID alone, since the public page lists them.
- Auth is in-memory (Map) — server restart invalidates all sessions.

### Naming

- Route files: `server/src/routes/<domain>.ts` (e.g. `socials.ts`, `payments.ts`).
- Handler functions: use Fastify's inline async `(request, reply) => {}` pattern.
- Body/query interfaces: `interface XxxBody`, `interface XxxQuery`.

### Response Format

- Success: `{ data }` or direct entity/summary.
- Errors: `{ error: string }` with appropriate HTTP status code.
- Use `reply.code(N).send(...)` consistently.

### Soft-Delete

**Always use PATCH to soft-delete — never DELETE.**

When an entity should be removable but restorable (e.g. social sessions), mark it with a `deletedUTC` field instead of removing it from storage. The endpoint must be `PATCH /:id` with `deletedUTC` set in the request body, **not** `DELETE /:id`.

**Why PATCH, not DELETE?**

| Aspect | DELETE | PATCH |
|--------|--------|-------|
| Semantics | "Remove this resource entirely" | "Partially update this resource" |
| REST accuracy | Violated — resource still exists | Correct — only one field changes |
| Intent clarity | Misleading — implies permanent removal | Clear — resource persists |
| Future extensibility | N/A | Can add more fields (`deletedBy`, etc.) |

**How it works:**

1. **Request:** `PATCH /socials/:id` with body `{ deletedUTC: "2026-12-10T12:00:00.000Z" }`
2. **Backend:** Sets `deletedUTC` on the entity, returns `{ deleted: true }`
3. **GET endpoints:** Filter out entities where `deletedUTC` is set
4. **Frontend:** Optimistically sets `deletedUTC` in the cache; undo clears it back to `null`
5. **Cleanup:** A separate script (run periodically) permanently removes soft-deleted entities and their related data

**Rules:**

- Soft-delete uses `PATCH /:id` with `{ deletedUTC: "<ISO 8601>" }` in the body.
- The `deletedUTC` field is `string \| null` on the entity type.
- All GET/list endpoints must filter `deletedUTC != null`.
- Public endpoints must also reject soft-deleted entities (return 404).
- A separate cleanup process permanently removes soft-deleted records.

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
