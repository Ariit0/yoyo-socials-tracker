# Drinks Feature Migration Plan

## Overview

Migrate drinks functionality from `raymiie/ybc-socials` into `yoyo-socials-tracker` as a decoupled addon module. Drinks are scoped to a social session and tracked separately from attendee court-share payments.

## Architecture Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Route prefix | `/drinks` | Drinks is its own module, not nested under socials |
| Routing | React Router v7 | Proper route matching, dynamic segments, nested routes; replaces manual `Route` type + `popstate` listener |
| Storage path | `drinks/{socialId}.json` | Flat namespace under `drinks/` subdirectory; mirrors existing per-social pattern (`{socialId}.json`) while keeping core data (`socials.json`, `attendances.json`) flat in `data/` root |
| Payments path | `payments/{socialId}.json` | Moved from flat root for consistency with drinks subdirectory pattern |
| Master list | Global admin-only templates | Reusable menu; socials inherit prices at assignment (snapshot) |
| Custom drinks | Allowed per-social | One-off items not in master list |
| Admin UI | `/manage/drinks` route | Separate page, not modal; navigable from social detail |
| Cost tracking | Separate from attendee payments | No distribution; just tracking amounts |
| Stripe | Not integrated | Just tracking, no payment processing |
| Stock reservation timeout | Skipped for v1 | Stock is tracking, not real inventory |

## Data Models

### Master Drink (global, admin-only)

```typescript
interface MasterDrink {
  id: string;              // UUID
  name: string;            // e.g., "Bubble Tea", "Matcha Latte"
  priceCents: number;      // base price in cents
  kind: 'drink' | 'topping';
  active: boolean;         // soft-delete master items
  createdAt: string;       // ISO 8601 string
}
```

### Social Drink (per-social menu, price snapshot)

```typescript
interface SocialDrink {
  id: string;              // UUID
  socialId: string;        // references the social
  masterDrinkId?: string;  // link to master (undefined = custom one-off)
  name: string;            // snapshot or custom name
  priceCents: number;      // price at assignment time (frozen)
  stock?: number | null;   // optional stock limit (null = unlimited)
  kind: 'drink' | 'topping';
  active: boolean;         // soft-delete from this social's menu
  createdAt: string;       // ISO 8601 string
}
```

### Drink Order (public ordering)

```typescript
interface DrinkOrder {
  id: string;              // UUID
  socialId: string;        // which social this order belongs to
  attendeeId: string;      // UUID referencing the attendee
  attendeeName: string;    // display name (from attendee list, for display only)
  drinkId: string;         // references SocialDrink
  quantity: number;
  unitCents: number;       // price snapshot at order time
  status: OrderStatus;
  note?: string;           // e.g., "no ice", "extra hot"
  createdAt: string;       // ISO 8601 string
}

type OrderStatus =
  | 'pending'    // just placed, not yet confirmed
  | 'paid'       // payment received
  | 'refunded'   // money returned
  | 'expired'    // social passed, order no longer valid
  | 'tab'        // on card tab (charged with court share later)
  | 'unpaid'     // in-person, collect at session
  | 'cancelled'; // order cancelled by player or host
```

### Store Data

```typescript
// Extended StoreData (add these fields to existing interface)
interface StoreData {
  // ... existing fields (socials, payments, attendances, authTokens)
  drinks: Record<string, MasterDrink>;       // master drinks keyed by UUID
  socials: {
    [socialId: string]: {
      drinks: SocialDrink[];
      orders: DrinkOrder[];
    };
  };
}
```

- Master drinks stored as `Record<string, MasterDrink>` (object keyed by UUID, not array)
- No separate `DrinksStoreData` interface — `drinks` and `socials` fields added directly to `StoreData`

## Backend Changes

### 1. Types (`server/src/types.ts`)

Add new interfaces:
- `MasterDrink`
- `SocialDrink`
- `DrinkOrder` + `OrderStatus` type
- Extend `StoreData` with `drinks` and `socials` fields directly

### 2. Store Layer (`server/src/store/`)

**`store/index.ts`** — Add abstract methods:
```typescript
// Master drinks
getMasterDrinks(): Promise<MasterDrink[]>
createMasterDrink(drink: Omit<MasterDrink, 'id' | 'createdAt'>): Promise<MasterDrink>
updateMasterDrink(id: string, updates: Partial<Omit<MasterDrink, 'id' | 'createdAt'>>): Promise<MasterDrink>
deleteMasterDrink(id: string): Promise<void>

// Social drinks & orders (per socialId)
getSocialDrinks(socialId: string): Promise<SocialDrink[]>
getSocialOrders(socialId: string): Promise<DrinkOrder[]>
createSocialDrink(socialId: string, drink: Omit<SocialDrink, 'id' | 'createdAt'>): Promise<SocialDrink>
updateSocialDrink(socialId: string, drinkId: string, updates: Partial<Omit<SocialDrink, 'id' | 'createdAt'>>): Promise<SocialDrink>
deleteSocialDrink(socialId: string, drinkId: string): Promise<void>
createDrinkOrder(socialId: string, order: Omit<DrinkOrder, 'id' | 'createdAt'>): Promise<DrinkOrder>
updateDrinkOrderStatus(socialId: string, orderId: string, status: OrderStatus): Promise<DrinkOrder>
getPublicDrinks(socialId: string): Promise<{ drinks: SocialDrink[]; orders: DrinkOrder[] }>
```

**`store.ts`** (local JSON) — Implement above methods using `data/drinks/` directory.

**`store-s3.ts`** (S3) — Implement above methods using `drinks/{socialId}.json` path pattern.

### 3. Routes (`server/src/routes/drinks.ts`)

**Master Drinks (admin-only, auth required):**

| Method | Route | Description |
|--------|-------|-------------|
| `GET` | `/` | List all active master drinks |
| `POST` | `/` | Create master drink |
| `PATCH` | `/:id` | Update master drink (name, price, kind, active) |
| `DELETE` | `/:id` | Soft-delete master drink (set active=false) |

**Social Drinks (admin-only, auth required):**

| Method | Route | Description |
|--------|-------|-------------|
| `GET` | `/social/:socialId` | Get drink menu for a social |
| `POST` | `/social/:socialId` | Add drink (from master or custom) |
| `PATCH` | `/social/:socialId/:drinkId` | Update drink (price, stock, name) |
| `DELETE` | `/social/:socialId/:drinkId` | Remove drink from menu |
| `POST` | `/social/:socialId/copy` | Copy menu from previous social |

**Drink Orders (public, no auth):**

| Method | Route | Description |
|--------|-------|-------------|
| `GET` | `/public/:socialId` | Get available drinks + existing orders |
| `POST` | `/public/:socialId/orders` | Place a drink order |
| `PATCH` | `/public/:socialId/orders/:orderId` | Update order status (player cancels own order) |

**Admin Orders (admin-only, auth required):**

| Method | Route | Description |
|--------|-------|-------------|
| `GET` | `/social/:socialId/orders` | Get all orders for a social |
| `PATCH` | `/social/:socialId/orders/:orderId/status` | Host marks order status (e.g., unpaid → paid) |

### 4. Server Entry (`server/src/index.ts`)

Register drinks router:
```typescript
import drinksRouter from './routes/drinks.js';
app.register(drinksRouter, { prefix: '/badminton/drinks' });
```

### 5. Auth (`server/src/routes/auth.ts`)

Extend admin auth check to also protect `/drinks` admin routes (reuse existing `verifyAuth` middleware).

## Frontend Changes

### 1. Types (`client/src/types.ts`)

Mirror backend types:
- `MasterDrink`, `SocialDrink`, `DrinkOrder`, `OrderStatus`

### 2. API Client (`client/src/api.ts`)

Add drink endpoint functions:
```typescript
// Master drinks
export async function getMasterDrinks(): Promise<MasterDrink[]>
export async function createMasterDrink(input: CreateMasterDrinkInput): Promise<MasterDrink>
export async function updateMasterDrink(id: string, input: UpdateMasterDrinkInput): Promise<MasterDrink>
export async function deleteMasterDrink(id: string): Promise<void>

// Social drinks
export async function getSocialDrinks(socialId: string): Promise<SocialDrink[]>
export async function createSocialDrink(socialId: string, input: CreateSocialDrinkInput): Promise<SocialDrink>
export async function updateSocialDrink(socialId: string, drinkId: string, input: UpdateSocialDrinkInput): Promise<SocialDrink>
export async function deleteSocialDrink(socialId: string, drinkId: string): Promise<void>
export async function copySocialMenu(socialId: string): Promise<void>

// Public orders
export async function getPublicDrinks(socialId: string): Promise<PublicDrinkData>
export async function createDrinkOrder(socialId: string, input: CreateDrinkOrderInput): Promise<DrinkOrder>
export async function updateDrinkOrderStatus(socialId: string, orderId: string, status: OrderStatus): Promise<DrinkOrder>

// Admin orders
export async function getSocialOrders(socialId: string): Promise<DrinkOrder[]>
export async function updateOrderStatus(socialId: string, orderId: string, status: OrderStatus): Promise<DrinkOrder>
```

### 3. Vite Proxy (`client/vite.config.ts`)

Add proxy entry:
```typescript
'/badminton/drinks': 'http://localhost:4000',
```

### 4. Hooks (`client/src/hooks/`)

React Query hooks using existing pattern (mirroring `useSocials.ts`):
- `useMasterDrinks()` — query + mutations for master drink CRUD
- `useSocialDrinks(socialId)` — query + mutations for social drink menu
- `useSocialOrders(socialId)` — query + mutations for social drink orders
- `usePublicDrinks(socialId)` — query public drink data (no mutations)

### 5. Components (Atomic Design)

Following the existing Atomic Design pattern — no `features/` folder.

**Organisms** (`client/src/components/organisms/`):
- `DrinkCard.tsx` — Single drink with name, price, stock, quantity stepper
- `DrinkMenu.tsx` — Groups drinks by kind, running total, payment mode selector
- `DrinkOrderList.tsx` — Orders grouped by attendee, status badges, cancel button
- `DrinkConfigTable.tsx` — Admin table: inline edit, add/copy/delete
- `DrinkStats.tsx` — Summary: total orders, revenue, per-status breakdown
- `DrinkKindFilter.tsx` — Filter pills for drink kinds

**Templates** (`client/src/components/templates/`):
- `AdminDrinksView.tsx` — Full-screen admin: Master Drinks + Social Menu tabs
- `PublicDrinkOrderView.tsx` — Public ordering: menu + steppers + existing orders

**Barrel exports:**
- `client/src/components/organisms/index.ts` — export new organisms
- `client/src/components/templates/index.ts` — export new templates

**Dependency rules (Atomic Design):**
- Organisms → atoms + molecules + existing organisms (if needed)
- Templates → atoms + molecules + organisms (zero business logic, zero API calls)
- Pages → templates + organisms + hooks + api

### 6. Pages

#### `client/src/pages/AdminDrinksPage.tsx`
- Thin wrapper around `AdminDrinksView` template
- Handles URL state (socialId selection, tab switching)
- Consumes `useMasterDrinks()` and `useSocialDrinks()` hooks

#### `client/src/pages/PublicDrinkOrderPage.tsx`
- Thin wrapper around `PublicDrinkOrderView` template
- URL: `/socials/:socialId/drinks`
- Consumes `usePublicDrinks()` hook
- Auth: no auth required (public)

### 7. Navigation

**Admin sidebar / dashboard:**
- Add "Configure Drinks" button/link in social detail view
- Add `/manage/drinks` route to admin navigation

**Public routes:**
- Add `/socials/:socialId/drinks` route for public ordering
- Link from social registration/public page

## Ordering Flow

```
1. Admin configures social drink menu
   ├─ Select from master drinks (copies name + price)
   └─ Or create custom one-off drinks

2. Player registers for social (existing flow)

3. Player visits /socials/:socialId/drinks
   ├─ Sees available drinks
   ├─ Selects quantities
   ├─ Chooses payment mode:
   │   ├─ Card → status: 'tab'
   │   └─ In-person → status: 'unpaid'
   └─ Places order → POST /drinks/public/:socialId/orders

4. Host manages orders
   ├─ Views all orders in admin
   ├─ Marks unpaid → paid (in-person collection)
   └─ Later: tab orders included in court-share charge
```

## File Changes Summary

### Backend (server/)
| File | Change |
|------|--------|
| `src/types.ts` | Add `MasterDrink`, `SocialDrink`, `DrinkOrder`, `OrderStatus`, extend `StoreData` |
| `src/store/index.ts` | Add 14 abstract drink methods |
| `src/store.ts` | Implement local JSON drink methods |
| `src/store-s3.ts` | Implement S3 drink methods |
| `src/routes/drinks.ts` | **NEW** — drink route handlers |
| `src/index.ts` | Register drinks router |

### Frontend (client/)
| File | Change |
|------|--------|
| `src/types.ts` | Add drink types mirroring backend |
| `src/api.ts` | Add 20+ drink API functions |
| `src/vite.config.ts` | Add `/badminton/drinks` proxy |
| `src/hooks/useMasterDrinks.ts` | **NEW** — Master drink React Query hooks |
| `src/hooks/useSocialDrinks.ts` | **NEW** — Social drink menu hooks |
| `src/hooks/useSocialOrders.ts` | **NEW** — Social drink order hooks |
| `src/hooks/usePublicDrinks.ts` | **NEW** — Public drink data hooks |
| `src/components/organisms/DrinkCard.tsx` | **NEW** — Single drink with stepper |
| `src/components/organisms/DrinkMenu.tsx` | **NEW** — Grouped menu + running total |
| `src/components/organisms/DrinkOrderList.tsx` | **NEW** — Orders by attendee |
| `src/components/organisms/DrinkConfigTable.tsx` | **NEW** — Admin inline edit table |
| `src/components/organisms/DrinkStats.tsx` | **NEW** — Revenue + status breakdown |
| `src/components/organisms/DrinkKindFilter.tsx` | **NEW** — Filter pills |
| `src/components/templates/AdminDrinksView.tsx` | **NEW** — Admin: Master + Social tabs |
| `src/components/templates/PublicDrinkOrderView.tsx` | **NEW** — Public: menu + orders |
| `src/pages/AdminDrinksPage.tsx` | **NEW** — Thin wrapper for admin route |
| `src/pages/PublicDrinkOrderPage.tsx` | **NEW** — Thin wrapper for public route |
| `src/App.tsx` | Add routes for drinks pages |

## Implementation Order

1. **Backend types + store layer** — foundation for everything
2. **Backend routes** — API endpoints
3. **Frontend types + API client** — bridge between frontend and backend
4. **Frontend hooks** — React Query data layer
5. **Admin UI** — master drinks + social menu management
6. **Public ordering UI** — player-facing drink orders
7. **Navigation integration** — wire up routes and links
8. **Testing + polish** — type-check, edge cases

## Notes

- All drink storage is per-social (same pattern as payments/attendances)
- Master drinks are global and shared across all socials
- Price snapshots at assignment time mean menu changes don't affect past orders
- Soft-delete pattern consistent with existing `deletedUTC` / `active` patterns
- No infra changes needed — storage uses existing S3 bucket + local JSON
