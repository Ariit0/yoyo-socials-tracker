# Storage Architecture

## Current State: S3 JSON Files

### File Layout

Paths are relative to the project-root `data/` directory locally, or the bucket root on S3.

| File | Content | DynamoDB Target |
|------|---------|-----------------|
| `socials.json` | `Social[]` — all social records | `socials` table |
| `payments/{socialId}.json` | `Payment[]` — payments for one social | `payments` table |
| `attendances.json` | `Attendance[]` — attendance records | `attendances` table |
| `drinks/catalog.json` | `CatalogDrink[]` — reusable drinks (global) | `drinkCatalog` table |
| `drinks/menus/{socialId}.json` | `SocialDrink[]` — one social's menu | `socialDrinks` table |
| `drinks/orders/{socialId}.json` | `DrinkOrder[]` — one social's drink orders | `drinkOrders` table |

### Legacy Layout and Read-Time Migration

Older data uses a different shape. Rather than a one-off migration script (the AWS CLI is unreliable here), both stores migrate on read:

| Legacy | Current | How it's handled |
|--------|---------|------------------|
| `{socialId}.json` (payments in the root) | `payments/{socialId}.json` | Reads fall back to the legacy path when the new one is missing. Writes always go to the new path, so each social migrates on its next payments write (`updatePayments` always writes; `updateStore` writes only socials whose payment amounts changed). Legacy files are left in place. |
| `Social.courtCostPerHour`, `tubesCostPerSession`, `fixedPrice`, `Payment.amount` (float dollars) | `…Minor` integer fields (cents) | `migrateMoney` (`store/store-migrate.ts`) converts them on every read and before every write (×100: legacy money was always AUD) and drops the old keys. Socials are rewritten on their next write; a payments file on its next payments write. |
| `Payment.paidAt` | `Payment.paidUTC` | `migrateTimestamps` (`store/store-migrate.ts`) renames it on every read, never overwriting an existing `paidUTC`. |
| `DrinkOrder` without `toppings` (placed before toppings were add-ons) | `toppings: []` | `migrateDrinkOrders` (`store/store-migrate.ts`) backfills it in the store dispatcher (`store/index.ts`) on every read and before every write, for both backends. |

Cost: a social with no payments file at either path costs one extra S3 GET per `readStore`. Use the same pattern (read fallback + write to the new shape) for future data-shape changes.

### Storage Backends

The store abstraction (`server/src/store/index.ts`) dispatches to two backends:

| Backend | When | Implementation |
|---------|------|----------------|
| **S3** | `USE_S3=true` (prod) | `server/src/store-s3.ts` — reads/writes JSON objects in S3 |
| **Local** | dev | `server/src/store.ts` — reads/writes JSON files on disk |

Both backends implement the same interface:

```ts
readStore()              → StoreData (all socials + payments + attendances)
updateStore(mutator)     → T (mutate socials, optionally mutate payments in-place)
readPayments(socialId)   → Payment[]
updatePayments(socialId, mutator) → T (mutate payments for one social)
readAttendances()        → Attendance[]
updateAttendances(mutator) → T (mutate all attendances)

// Drinks — separate files, not part of StoreData (typed by DrinksBackend in store/index.ts)
readCatalogDrinks()                 → CatalogDrink[]
updateCatalogDrinks(mutator)        → T
readDrinkMenu(socialId)             → SocialDrink[]
updateDrinkMenu(socialId, mutator)  → T
readDrinkOrders(socialId)           → DrinkOrder[]
updateDrinkOrders(socialId, mutator) → T
```

A third backend, `server/src/store-dynamodb.ts`, exists as a partial prototype (no attendances or drinks) and is **not** wired into the dispatcher.

### Purging Soft-Deleted Data

Soft-deleted records (`deletedUTC`) are kept for **14 days** (`PURGE_RETENTION_DAYS`), then `purgeDeleted()` (`server/src/store/purge.ts`) removes them for good:

| Data | Removed |
|---|---|
| Social deleted > 14 days ago | Its record, plus `payments/{id}.json` (and the legacy key), `drinks/menus/{id}.json`, `drinks/orders/{id}.json` and its payments' attendance records |
| Catalog / menu drink deleted > 14 days ago | The drink (orders keep their own copy of name and price) |
| Attendance whose payment no longer exists | Once its `updatedUTC` is > 14 days old |

Cancelled drink orders are order history, not soft-deleted, and are kept. Removing an attendee deletes their attendance record straight away (organiser delete and self-unregister).

- **Prod:** an EventBridge rule (`infrastructure/terraform/purge.tf`) invokes the API Lambda every 14 days (`rate(14 days)`, counted from when the rule is created) with `{ "task": "purge" }`, so deleted data lasts 14–28 days (add `"dryRun": true` in a console test event to only report). The result is logged to CloudWatch. Bucket versioning keeps purged objects recoverable.
- **Local:** `cd server && npm run purge` (`-- --dry-run` to only report).

It reads first and writes only when something has expired, through the normal store functions (same write queue and locking).

### Default Drink Catalog

`DEFAULT_DRINK_CATALOG` (`server/src/store/seed-drinks.ts`) is the standard list of drinks and toppings. `seedDrinkCatalog()` adds each one whose name (case-insensitive) isn't already a live catalog drink, marked `isDefault`, so it is safe to re-run. It never changes an existing drink's name or price; one that has never had a default setting gets marked as a default.

Catalog drinks with `isDefault` (starred on the catalog page) go onto a new social's menu when it is created with **Add default drinks** ticked (`addDefaultDrinks` on `POST /socials`). They are copied like any catalog drink: price snapshots, and only drinks in the social's currency.

- **Local:** `cd server && npm run seed:drinks`
- **Prod:** Lambda console → `yoyo-api-{env}` → Test, event `{ "task": "seed-drinks" }`

### Concurrency Model

**Write queue**: A promise chain serializes all mutations within a single process.

```ts
let writeQueue: Promise<void> = Promise.resolve();
// Each update call chains: writeQueue = writeQueue.then(run, run);
```

**Limitations**:
- The queue only serializes requests **within a single Lambda invocation**.
- Concurrent Lambda invocations (multiple warm containers) each have their own queue — no cross-process serialization.
- On S3, two concurrent Lambda containers can read the same data, mutate independently, and overwrite each other's writes (lost update problem).

### Mitigation: Optimistic Locking

Added `version` field to `Payment` to detect concurrent mutations:

```ts
interface Payment {
  id: string;
  // ... other fields
  version: number; // incremented on every mutation
}
```

`updateStore` snapshots payment versions before the mutator runs, then verifies them before writing back. If any version has changed, the entire operation retries (up to 3 attempts).

**What it protects**: `updateStore` → `updatePayments` race (e.g., admin changes headcount limit while someone self-registers).

**What it doesn't protect**: `updatePayments` → `updateStore` race (accepting the small window — single payment create/delete, low frequency).

---

## Target State: DynamoDB

### Why DynamoDB

| Concern | S3 JSON | DynamoDB |
|---------|---------|----------|
| ACID writes | No (read-modify-write) | Yes (atomic updates, transactions) |
| Concurrent mutations | Lost updates possible | No race conditions with atomic updates |
| Waitlist reordering | Read-modify-write in memory | `UpdateItem` with expressions — no read needed |
| Multi-account scale | Single file becomes bottleneck | Scales horizontally, partitioned by key |
| Cost at current scale | ~$0/month | ~$1-5/month (on-demand) |

### Planned Table Design

Flat items, no nesting. Three tables matching the current file layout.

#### `socials` table

| Attribute | Type | Role |
|-----------|------|------|
| `pk` | String | Partition key — `social:{socialId}` |
| `name` | String | Social name |
| `date` | String | YYYY-MM-DD |
| `timezone` | String | IANA timezone |
| `note` | String | Optional note |
| `courtCostPerHourMinor` | Number | Court cost per hour, minor units of `currency` |
| `tubesCostPerSessionMinor` | Number | Cost per tube, minor units |
| `tubesUsed` | Number | Tubes used |
| `durationHours` | Number | Session duration |
| `pricingMode` | String | `'distributed' \| 'fixed'` |
| `fixedPriceMinor` | Number | Optional fixed price, minor units |
| `currency` | String | ISO 4217, for all of the social's money (missing = AUD) |
| `headcountLimit` | Number | Optional active attendee cap |
| `deletedUTC` | String | Soft delete timestamp |
| `createdUTC` | String | Creation timestamp |
| `updatedUTC` | String | Last update timestamp |

#### `payments` table

| Attribute | Type | Role |
|-----------|------|------|
| `pk` | String | Partition key — `payment:{paymentId}` |
| `sk` | String | Sort key — `social:{socialId}` |
| `socialId` | String | Indexed via GSI |
| `participantName` | String | Attendee name |
| `amountMinor` | Number | Charge, minor units of the social's currency |
| `paid` | Boolean | Payment status |
| `paidUTC` | String | Payment timestamp |
| `waitlistPosition` | Number | Null = active, positive = waitlist position |
| `version` | Number | Optimistic lock counter |
| `createdUTC` | String | Creation timestamp |
| `updatedUTC` | String | Last update timestamp |

**GSI**: `gsi1pk = social`, `gsi1sk = createdUTC` — query all payments for a social, ordered by creation time.

#### `attendances` table

| Attribute | Type | Role |
|-----------|------|------|
| `pk` | String | Partition key — `attendance:{attendanceId}` |
| `paymentId` | String | Reference to payment |
| `socialId` | String | Reference to social |
| `name` | String | Attendee name |
| `attended` | Boolean | Whether they attended |
| `createdAt` | String | Registration timestamp |
| `updatedUTC` | String | Last update timestamp |

### Access Pattern Mapping

| Current Operation | S3 JSON | DynamoDB |
|-------------------|---------|----------|
| List socials | Read `socials.json` | Scan `socials` table |
| Get one social | Read `socials.json`, filter | GetItem(`pk=social:{id}`) |
| Get social + payments | Read `socials.json` + each `{id}.json` | GetItem(social) + Query(payments by SK) |
| Create social | Write `socials.json` + `{id}.json` | PutItem(social) + TransactWrite(payments) |
| Update social | Read → mutate → write | UpdateItem(social) + optional TransactWrite(payments) |
| Delete social | Read → mutate → write | TransactWriteItems (delete social + payments + attendances) |
| Create payment | Read `{id}.json` → mutate → write | TransactWriteItems (payment + attendance) |
| Delete payment | Read `{id}.json` → mutate → write | TransactWriteItems (delete payment + attendance) |
| Waitlist reorder | Read → sort → mutate → write | UpdateItem with expression (atomic decrement) |
| Sync unpaid amounts | Read → mutate amounts → write | UpdateItem per unpaid payment |

### Migration Path

#### Phase 1: Prepare S3 structure (current)
- [x] Flat data model (no nested objects)
- [x] Consistent field naming (camelCase, matches DynamoDB attribute names)
- [x] `version` field on Payment for optimistic locking
- [x] Abstract store interface (`store/index.ts`) — routes don't know the backend
- [x] `headcountLimit` and `waitlistPosition` fields added

#### Phase 2: Build DynamoDB store
- [ ] Complete `store-dynamodb.ts` (a partial prototype exists: socials + payments only) and wire it into `store/index.ts`
- [ ] Terraform: `aws_dynamodb_table` resources + IAM policies
- [ ] Env var: `USE_DYNAMODB=true` switches backend (same pattern as `USE_S3`)
- [ ] Routes: zero changes needed

#### Phase 3: Migrate data
- [ ] One-off migration script: read S3 JSON → write DynamoDB
- [ ] Verify data integrity after migration
- [ ] Switch production to DynamoDB

#### Phase 4: Deprecate S3
- [ ] Keep S3 as fallback during transition
- [ ] Remove S3 backend after verification period

---

## Design Decisions for Migration Readiness

### 1. Flat items, no nesting

Every entity is a separate file (S3) / item (DynamoDB). No embedded arrays or objects:

```jsonc
// Current: flat, ready for DynamoDB
{
  "id": "pay_123",
  "socialId": "soc_456",
  "participantName": "Alice",
  "amountMinor": 1000,
  "paid": false
}

// NOT: nested (harder to query individually)
{
  "socialId": "soc_456",
  "payments": [
    { "id": "pay_123", "participantName": "Alice", ... }
  ]
}
```

### 2. Consistent field naming

Field names on the server match the DynamoDB attribute names directly. No transformation layer needed:

| Field | Type | Notes |
|-------|------|-------|
| `id` | string | UUID, used as part of DynamoDB key |
| `socialId` | string | FK reference, used in DynamoDB SK/GSI |
| `participantName` | string | Maps to DynamoDB String |
| `paid` | boolean | Maps to DynamoDB Boolean |
| `amountMinor` | number | Integer minor units of the social's currency |
| `priceMinor` / `unitPriceMinor` | number | Drinks: integer minor units (650 = $6.50) |
| `currency` | string | ISO 4217 code (`Social.currency`, drinks) |
| `createdAt` | string | YYYY-MM-DD or ISO 8601 |
| `createdUTC` | string | ISO 8601 timestamp |
| `updatedUTC` | string | ISO 8601 timestamp |
| `deletedUTC` | string \| null | ISO 8601 or null (soft delete) |

### 3. Abstract store interface

The routes import from `store/index.ts` and use the same functions regardless of backend:

```ts
import { readStore, updateStore, updatePayments } from '../store/index.js';
```

Swapping S3 for DynamoDB only requires replacing `store-s3.ts` with `store-dynamodb.ts` and adding an env var switch. **Zero route changes.**

### 4. Idempotent mutations

Mutator functions are pure — they receive data and return mutated data. No side effects. This makes:
- Optimistic locking retries safe (re-running a mutator produces the same result)
- Migration scripts simpler (same logic works on both backends)

```ts
// Pure: input → output, no I/O
updateStore((data) => {
  data.socials[idx].fixedPriceMinor = newPriceMinor;
  return data;
});
```

### 5. Version fields

`Payment.version` is incremented on every mutation. Used for:
- Optimistic locking on S3 (detect concurrent mutations)
- DynamoDB conditional writes (atomic updates without read-modify-write)

```ts
// S3: check version before write
if (payment.version !== expectedVersion) throw new ConflictError();

// DynamoDB: conditional update
UpdateItem({
  Key: { pk: `payment:${id}` },
  UpdateExpression: 'SET amountMinor = :amountMinor, version = version + :inc',
  ConditionExpression: 'version = :expectedVersion',
});
```

### 6. Money and currency

All money is **integer minor units + an ISO 4217 `currency`**: every money field ends in `Minor` (`courtCostPerHourMinor`, `tubesCostPerSessionMinor`, `fixedPriceMinor`, `Payment.amountMinor`, drinks' `priceMinor` / `unitPriceMinor`). `Social.currency` (missing = `'AUD'`) is the currency of everything on that social. Integers avoid float rounding drift and work for currencies with 0 or 3 decimal places.

Only hours × rate, tubes × price and the distributed split can produce fractions; each rounds to the nearest minor unit at that step (so distributed shares can sum to a cent or two off the total). The UI is AUD-only for now: there is no currency picker, and cross-social totals (dashboard, debt page, `GET /payments`) assume one currency. New money fields must follow this convention.
