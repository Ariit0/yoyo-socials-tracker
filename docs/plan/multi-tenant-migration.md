# Multi-Tenant Migration Plan

## Overview

Migrate the Yoyo Badminton Social Tracker from a single-organizer, JSON-file storage model to a multi-tenant architecture backed by DynamoDB. Each organizer gets isolated data, their own authentication credentials, and paginated access to social sessions.

## Why DynamoDB

The current JSON/S3 storage model has two fundamental limitations for multi-tenancy:

1. **No real pagination** — listing socials requires reading the entire `socials.json` file, slicing in memory, and discarding the rest. Latency and response size grow linearly with data.
2. **No native multi-tenant isolation** — directory prefixes in S3 keys work but require manual scoping at every read/write path.

DynamoDB solves both natively:
- **Pagination** via `Limit` + `ExclusiveStartKey` — constant cost regardless of total data
- **Multi-tenancy** via partition key (`organizerId`) — automatic isolation, zero chance of cross-organizer data leaks
- **No idle cost** — on-demand pricing, unlike RDS ($15-30/mo minimum)
- **No connection management** — unlike SQL, no connection pools or RDS Proxy needed

## Current Architecture

### Single-organizer model

- **Auth:** Single hardcoded credential pair (`AUTH_USERNAME`/`AUTH_PASSWORD` env vars, or Secrets Manager with one `{ username, password }` JSON)
- **Data:** Flat store — `socials.json` + `{socialId}.json` for payments
- **Routes:** No organizer context — all authenticated routes see all data
- **Storage:** S3 in production, local JSON files in dev

### Storage layer

```
server/src/store/
├── index.ts       # Dispatcher: S3 vs local (env-based)
├── store-s3.ts    # S3 adapter: read/write JSON objects
└── store.ts       # Local JSON adapter: read/write JSON files
```

### Auth flow

```
POST /badminton/auth/login → { username, password } → { token }
Token stored in-memory Map: token → { expiresAt }
Every authenticated route checks token validity
```

### Route structure

| Route | Auth | Description |
|-------|------|-------------|
| `POST /badminton/auth/login` | No | Login |
| `POST /badminton/auth/logout` | Yes | Logout |
| `GET /badminton/socials` | Yes | List all socials |
| `GET /badminton/socials/:id` | Yes | Get social details |
| `POST /badminton/socials` | Yes | Create social |
| `PATCH /badminton/socials/:id` | Yes | Update social |
| `DELETE /badminton/socials/:id` | Yes | Delete social |
| `GET /badminton/socials/:id/public` | No | Public social info |
| `POST /badminton/socials/:id/register` | No | Public self-register |
| `GET /badminton/payments` | No | List all payments |
| `PATCH /badminton/payments/:id` | Yes | Update payment |
| `DELETE /badminton/payments/:id` | Yes | Delete payment |

---

## Proposed Architecture

### DynamoDB Table Design

**Table: `Socials`** (on-demand capacity mode)

| Attribute | Type | Description |
|-----------|------|-------------|
| `PK` | String | Partition key: `ORG#{organizerId}` |
| `SK` | String | Sort key: `SOCIAL#{socialId}` |
| `organizerId` | String | Organizer identifier (duped from PK) |
| `name` | String | Session name |
| `date` | String | Session date (YYYY-MM-DD) |
| `timezone` | String (optional) | IANA timezone for registration cutoffs |
| `note` | String (optional) | Session notes |
| `courtCostPerHour` | Number | Court cost per hour |
| `tubesCostPerSession` | Number | Cost per tube |
| `tubesUsed` | Number | Tubes used |
| `durationHours` | Number | Session duration in hours |
| `pricingMode` | String | `'distributed'` or `'fixed'` |
| `fixedPrice` | Number (optional) | Fixed price per person |
| `payments` | List | Nested payment records |

**Access patterns:**

| Operation | DynamoDB API | RCUs |
|-----------|-------------|------|
| Get social by ID | `GetItem` with PK + SK | 1 |
| List socials (paginated) | `Query` with PK, `ScanIndexForward=false`, `Limit=20` | 20 (for 20 items) |
| Create social | `PutItem` | 0 |
| Update social | `UpdateItem` or `PutItem` | 0 |
| Delete social | `DeleteItem` | 0 |

**Pagination:**

```
Page 1: Query PK=ORG#yoyo, Limit=20, ScanIndexForward=false
→ Returns 20 newest socials
→ LastEvaluatedKey = { PK: "ORG#yoyo", SK: "SOCIAL#last" }

Page 2: Query PK=ORG#yoyo, Limit=20, ExclusiveStartKey=<from page 1>
→ Returns next 20 socials
→ Constant cost, constant latency
```

### Types

**Server types** (`server/src/types.ts`):

```typescript
export type PricingMode = 'distributed' | 'fixed';

export interface Social {
  id: string;
  organizerId: string;
  name: string;
  date: string;
  timezone?: string;
  note?: string;
  courtCostPerHour: number;
  tubesCostPerSession: number;
  tubesUsed: number;
  durationHours: number;
  pricingMode: PricingMode;
  fixedPrice?: number;
}

export interface Payment {
  id: string;
  socialId: string;
  participantName: string;
  amount: number;
  paid: boolean;
  paidUTC?: string;
  createdAt: string;
}

export interface SocialSummary extends Social {
  participants: number;
  totalCourtCost: number;
  totalTubesCost: number;
  totalCost: number;
  distributedCost: number;
  chargePerPerson: number;
  projectedRevenue: number;
  potentialProfit: number;
  collectedAmount: number;
  outstandingAmount: number;
  payments: Payment[];
}
```

**Client types** (`client/src/types.ts`): Same as server types. `organizerId` added to `SocialSummary` and `Social`.

### Authentication — Per-Organizer Credentials

**Secrets Manager** changes from:
```json
{ "username": "yoyo", "password": "secret" }
```
to:
```json
[
  { "organizerId": "org-yoyo",     "username": "yoyo",     "password": "..." },
  { "organizerId": "org-badminton", "username": "badminton", "password": "..." }
]
```

**Local dev:** New `AUTH_ORGANIZERS` env var with the same JSON array format.

**Login response** changes to:
```json
{ "token": "...", "organizerId": "org-yoyo", "username": "yoyo" }
```

**Token store** maps `token → { organizerId, expiresAt }` (instead of just `{ expiresAt }`).

### Storage Layer — DynamoDB Adapter

New file: `server/src/store-dynamodb.ts`

```typescript
// Core functions:
// - getItem(organizerId, socialId) → Social | null
// - queryItems(organizerId, { limit, exclusiveStartKey }) → { items, nextKey }
// - putItem(organizerId, social) → void
// - updateItem(organizerId, socialId, update) → Social
// - deleteItem(organizerId, socialId) → void
// - batchUpdate(mutations) → void (transact write for consistency)
```

The store dispatcher (`store/index.ts`) adds DynamoDB as a third option:
```
USE_DYNAMODB=true  → DynamoDB adapter
USE_S3=true        → S3 adapter (existing)
(neither)          → Local JSON adapter (existing, dev only)
```

### Route Updates

| Route | Before | After |
|-------|--------|-------|
| Authenticated socials | `GET /socials` → reads all | `GET /socials?limit=20&cursor=...` → query by organizerId from token |
| Authenticated payments | `GET /payments` → reads all | `GET /payments` → filter by organizerId from token |
| Public info | `GET /socials/:id/public` | `GET /socials/:organizerId/:id/public` |
| Public register | `POST /socials/:id/register` | `POST /socials/:organizerId/:id/register` |

Public routes now include `organizerId` in the URL path. This ensures public URLs are globally unique and the backend can immediately resolve which organizer's data to read.

### Frontend Changes

| Change | Details |
|--------|---------|
| Store `organizerId` | Alongside the auth token (localStorage) |
| Update login API | Accept `{ token, organizerId }` from server |
| Public URLs | Include `organizerId` in path: `/socials/${organizerId}/${socialId}/register` |
| SelfRegisterPage | Receive `organizerId` as prop alongside `socialId` |
| Social list pagination | Add cursor-based pagination to the social list |
| API layer | Authenticated endpoints unchanged (token scopes by organizer) |

### Infrastructure Changes

| File | Change |
|------|--------|
| `dynamodb.tf` (new) | DynamoDB table definition |
| `secrets.tf` | Change from single object to array of credentials |
| `lambda.tf` | Add `USE_DYNAMODB=true`, `DYNAMODB_TABLE` env vars; remove `USE_S3`, `S3_BUCKET_NAME` |
| `iam.tf` | Add DynamoDB read/write permissions to Lambda role |
| `superdevelopers-role-policy.json` | Add DynamoDB permissions for SuperDeveloper |

---

## Implementation Order

### Phase 1: Backend Types & Auth
1. Add `organizerId` to `Social` and `Payment` types (server + client)
2. Update auth to accept array of credentials
3. Login returns `{ token, organizerId }`
4. Token store includes `organizerId`

### Phase 2: DynamoDB Storage Layer
5. Create DynamoDB table (Terraform)
6. Implement `store-dynamodb.ts`
7. Update `store/index.ts` dispatcher to support DynamoDB

### Phase 3: Route Updates
8. Update socials routes — scope by organizerId, add pagination
9. Update payments routes — scope by organizerId
10. Update public routes — add `organizerId` to path

### Phase 4: Frontend
11. Store `organizerId` from login response
12. Update public URL generation
13. Update SelfRegisterPage to receive `organizerId`
14. Add pagination to social list

### Phase 5: Infrastructure
15. Add DynamoDB table to Terraform
16. Update Lambda IAM permissions
17. Update Secrets Manager format
18. Update Lambda environment variables

### Phase 6: Migration & Cleanup
19. Data migration script (JSON → DynamoDB)
20. Remove S3/local storage adapters (or keep for dev)

---

## Key Design Decisions

1. **Single DynamoDB table** — Socials + nested Payments in one document. Simpler than two tables with cross-table queries. Payments per social rarely exceed 100 (~20KB doc, well under 400KB limit).

2. **organizerId in partition key** — `PK = "ORG#{organizerId}"` ensures every query is automatically scoped. No risk of cross-organizer data leaks.

3. **organizerId in public URLs** — Explicit, globally unique URLs. No cross-organizer lookup overhead.

4. **on-demand capacity** — No provisioned capacity. Pay per request. Cost negligible for this workload.

5. **Payments nested in Social** — Always queried together. No need for separate table or GSI. Simpler model.

6. **Backward-compatible token format** — Old tokens still work (they just won't have organizerId until re-login).

---

## File Changes Summary

| Layer | Files |
|-------|-------|
| **Types** | `server/src/types.ts`, `client/src/types.ts` — add `organizerId` |
| **Auth** | `server/src/routes/auth.ts` — array credentials, return organizerId |
| **Store (DynamoDB)** | `server/src/store-dynamodb.ts` (new) — DynamoDB adapter |
| **Store (dispatcher)** | `server/src/store/index.ts` — add DynamoDB option |
| **Socials route** | `server/src/routes/socials.ts` — scope by organizerId, add pagination, update public paths |
| **Payments route** | `server/src/routes/payments.ts` — scope by organizerId |
| **Frontend API** | `client/src/api.ts` — login returns organizerId, update public URL helpers |
| **Frontend hooks** | `client/src/hooks/useSocials.ts` — add pagination support |
| **Frontend pages** | `client/src/pages/SelfRegisterPage.tsx` — receive organizerId prop |
| **Frontend App** | `client/src/App.tsx` — store organizerId from login response |
| **Infra (new)** | `infrastructure/terraform/dynamodb.tf` — DynamoDB table |
| **Infra (secrets)** | `infrastructure/terraform/secrets.tf` — array credentials |
| **Infra (lambda)** | `infrastructure/terraform/lambda.tf` — new env vars |
| **Infra (IAM)** | `infrastructure/terraform/iam.tf` — DynamoDB permissions |

---

## Migration Strategy

### Data Migration

A one-time migration script that:
1. Reads existing `socials.json` and `{socialId}.json` files
2. Creates DynamoDB items with `PK = "ORG#{defaultOrganizerId}"`, `SK = "SOCIAL#{socialId}"`
3. Embeds payments as a nested `payments` array in each Social item
4. The default organizer ID comes from the first entry in the credentials array

### Backward Compatibility

- Keep S3/local storage adapters for local development (`USE_S3=false`, no `USE_DYNAMODB`)
- DynamoDB only used in production
- No breaking changes to authenticated API endpoints (token scopes by organizer)
- Public routes change path — update frontend URLs before deploying backend

---

## Cost Estimate

| Service | Monthly Cost |
|---------|-------------|
| DynamoDB (on-demand) | ~$0.25 (current usage) |
| S3 (data bucket) | ~$0.01 (few MBs) |
| **Total** | **~$0.26/mo** |

Compared to RDS Aurora Serverless: ~$15-30/mo minimum.
