# Drinks Feature Plan

## Overview

Migrate drinks functionality from `raymiie/ybc-socials` into this app as a self-contained module under `/badminton/drinks`. Drinks are scoped to a social and tracked separately from attendee court-share payments.

**Status (2026-12-13):** backend and frontend done. Organisers manage the catalog at `/drinks` and each social's menu and drink payments at `/drinks/:socialId`; players order drinks (with toppings as add-ons) and see their own costs on the register page with their return link. Remaining work is under Follow-ups.

## Architecture Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Route prefix | `/badminton/drinks` | Drinks is its own module, not nested under socials |
| Organiser vs public routes | No prefix for organiser (auth) routes; public routes under `/public` | Mirrors `socials.ts`, where auth routes are unprefixed and public ones are marked |
| Reusable drink list | **Catalog** (global, organiser-only) | Socials copy drinks from the catalog onto their menu (price snapshot) |
| Custom drinks | Allowed per social | One-off items not in the catalog |
| Storage | Three flat JSON arrays (see below) | Matches the flat-storage rule in `storage.md`; each maps 1:1 to a future DynamoDB table |
| Soft-delete | `deletedUTC` via `PATCH`, never `DELETE` | Per `BACKEND_STANDARDS.md` → Soft-Delete |
| Money | `priceMinor` (integer minor units) + ISO 4217 `currency` | Future-proofs for currencies other than AUD |
| Who can order | Registered, non-waitlisted attendees (a `Payment` on the social) | `attendeeName` is taken from the payment, never the client |
| Ordering cutoff | Closes once the social's date has passed | Same `<` cutoff as registration — same-day is allowed |
| Cost tracking | Separate from attendee payments | Tab orders are included in the court-share charge later (not built yet) |
| Stripe | Not integrated | Tracking only |
| Stock limits | Deferred | Avoids decrement/restore rules and cross-file consistency for v1 |
| Toppings | Add-ons to a drink: an order is one drink plus any toppings, each once per drink | Decided 2026-12-13; a topping can't be ordered on its own. `2 ×` a drink doubles its toppings |
| Distributed socials in "Your costs" | Drinks only, no social cost or combined total | Decided 2026-12-13: a distributed share is only finalised at the end of / after the session |
| Drink payments | Tracked per order, separately from the social (court) cost | Drinks and the social cost can be paid to different people |
| Routing (frontend) | Extend the existing `pushState`/`popstate` routing, later React Router v7 | Decided 2026-12-13: one new route (`/drinks`) didn't justify React Router at first; migrated later the same day as its own refactor (`docs/architecture/frontend-architecture.md` → Routing) |
| Organiser UI | Catalog page (`/drinks`) + a drinks page per social (`/drinks/:socialId`) | A screen dedicated to menu set-up and drink payments; the social's dashboard details link to it ("Manage drinks") |
| Player UI | A Drinks section on the register page | The return link already lands there and identifies the player's group |

## Storage

| File (local `data/` · S3 key) | Content | Store functions |
|---|---|---|
| `drinks/catalog.json` | `CatalogDrink[]` (global) | `readCatalogDrinks` / `updateCatalogDrinks` |
| `drinks/menus/{socialId}.json` | `SocialDrink[]` | `readDrinkMenu` / `updateDrinkMenu` |
| `drinks/orders/{socialId}.json` | `DrinkOrder[]` | `readDrinkOrders` / `updateDrinkOrders` |

Drinks are **not** part of `StoreData`. All functions go through `store/index.ts` (typed by the `DrinksBackend` interface) and serialise through the store's write queue. A missing file reads as `[]`. `store-dynamodb.ts` does not implement drinks (it isn't wired into the dispatcher yet).

## Data Models

Defined in `server/src/types.ts`, mirrored in `client/src/types.ts`.

```typescript
type DrinkKind = 'drink' | 'topping';
type DrinkOrderStatus = 'tab' | 'unpaid' | 'paid' | 'refunded' | 'cancelled';

interface CatalogDrink {
  id: string;
  name: string;
  priceMinor: number;          // integer minor units of `currency` (650 = $6.50 AUD)
  currency: string;            // ISO 4217, defaults to 'AUD'
  kind: DrinkKind;
  createdUTC: string;
  updatedUTC: string;
  deletedUTC?: string | null;
}

interface SocialDrink {
  id: string;
  socialId: string;
  catalogDrinkId: string | null; // null = custom one-off drink
  name: string;                  // snapshot of the catalog name, or custom
  priceMinor: number;            // frozen at assignment
  currency: string;              // always the social's currency
  kind: DrinkKind;
  createdUTC: string;
  updatedUTC: string;
  deletedUTC?: string | null;
}

interface OrderTopping {
  drinkId: string;        // SocialDrink.id of a 'topping'
  name: string;           // snapshot
  unitPriceMinor: number; // snapshot, added once per drink
}

interface DrinkOrder {
  id: string;
  socialId: string;
  attendeeId: string;     // Payment.id
  attendeeName: string;   // snapshot of Payment.participantName (server-set)
  drinkId: string;        // SocialDrink.id of a 'drink' (legacy orders may reference a topping)
  drinkName?: string;     // snapshot; missing on orders placed before toppings
  toppings: OrderTopping[]; // [] on legacy orders (backfilled on read)
  qty: number;            // positive integer
  unitPriceMinor: number; // the drink's price snapshot, excluding toppings
  currency: string;       // snapshot of the drink's currency
  status: DrinkOrderStatus;
  paidFrom?: DrinkOrderStatus; // 'tab' | 'unpaid' it was paid from, so un-marking restores it
  note?: string;          // trimmed, max 200 chars
  createdUTC: string;
  updatedUTC: string;
}
```

`Social` gained `currency?: string` (ISO 4217; missing = `'AUD'`, see `utils/currency.ts`).

Order total = `qty × (unitPriceMinor + Σ toppings[].unitPriceMinor)`. Orders placed before toppings were add-ons have no `toppings` field; `migrateDrinkOrders` (`store/store-migrate.ts`) backfills `[]` in the store dispatcher, on read and before writes.

### Currency rules

- A social's currency defaults to AUD and is exposed on `PublicSocialInfo`.
- It **cannot change** once the social has live menu drinks or any orders (409).
- Custom menu drinks always take the social's currency.
- A catalog drink can only be added to a social with the same currency (409).
- Menu copy is refused between socials with different currencies (409).
- Orders snapshot the drink's price and currency.

## Routes

All under `/badminton/drinks`. Full request/response detail: `docs/api/openapi.yaml`.

| Who | Method | Route | Notes |
|---|---|---|---|
| organiser | GET | `/catalog` | Excludes soft-deleted |
| organiser | POST | `/catalog` | `{ name, priceMinor, currency?, kind? }` |
| organiser | PATCH | `/catalog/:id` | `name` / `priceMinor` / `kind` / `currency`; `{ deletedUTC }` soft-deletes, `null` restores |
| organiser | GET | `/socials/:socialId/menu` | Excludes soft-deleted |
| organiser | POST | `/socials/:socialId/menu` | `{ catalogDrinkId }` or custom `{ name, priceMinor, kind? }` |
| organiser | PATCH | `/socials/:socialId/menu/:drinkId` | As catalog PATCH, minus `currency`; `catalogDrinkId` never changes |
| organiser | POST | `/socials/:socialId/menu/copy` | `{ fromSocialId, replace? }`; 409 if target non-empty without `replace` (replace soft-deletes) |
| organiser | GET | `/socials/:socialId/orders` | All orders |
| organiser | PATCH | `/socials/:socialId/orders/:orderId` | `{ status }`, subject to transition rules |
| public | GET | `/public/:socialId/menu` | Excludes soft-deleted |
| public | GET | `/public/:socialId/orders` | Orders of everyone in the caller's registration group |
| public | POST | `/public/:socialId/orders` | `{ attendeeId, drinkId, qty, status: 'tab' \| 'unpaid', note? }` — `attendeeId` must be in the caller's group |
| public | PATCH | `/public/:socialId/orders/:orderId` | `{ status: 'cancelled' }` — the group's own orders only |

The order routes need the player's return-link token in `X-Registration-Token` (403 otherwise); see `docs/plan/registration-tokens.md`. The ordering page should only offer the people in that group ("Ordering for: You / Friend 1 / …").

Every route checks the social exists and isn't soft-deleted (404). Organiser routes use the shared `requireAuth` preHandler.

## Order Status Rules

Implemented in `server/src/utils/drinkOrderStatus.ts` (pure functions).

| From | Organiser may move to | Player may cancel? |
|---|---|---|
| `tab` / `unpaid` | `paid`, `cancelled` | Yes, before the cutoff |
| `paid` | `refunded`, or back to `tab` / `unpaid` (un-mark paid) | No |
| `cancelled` | `unpaid` or `tab` (undo, back to its payment mode) | No |
| `refunded` | — | No |

Marking an open order paid records its old status in `paidFrom`; the UI un-marks back to it (or `unpaid` when missing) and the server then clears `paidFrom`.

Cancelled orders are hidden in both UIs (the organiser gets an Undo toast right after cancelling; players confirm first, since they can't undo). Refunded orders stay visible.

**Prep:** `DrinkOrder.preparedUTC` (null/missing = still to make) is set by the organiser via `PATCH /socials/:socialId/orders/:orderId/prepared` `{ prepared }`, separate from payment status; only tab/unpaid/paid orders (409 otherwise). Players can't cancel a drink once it's made (409).

Anything else returns 409 (including setting the same status). A player cancelling someone else's order gets 404. Organisers can still settle orders after the social's date.

## Ordering Flow

```
1. Organiser builds the social's menu
   ├─ Adds drinks from the catalog (copies name + price)
   ├─ Adds custom one-off drinks
   └─ Or copies another social's menu
2. Player registers for the social (existing flow) → gets a Payment
3. Player orders: POST /drinks/public/:socialId/orders
   ├─ One drink + any toppings (toppingIds), qty
   ├─ Card → status 'tab'
   └─ In person → status 'unpaid'
4. Player may cancel their own open order until the social's date passes
5. Organiser manages orders
   ├─ Marks unpaid/tab → paid (or all of one attendee's open orders at once)
   ├─ Refunds paid orders, cancels or un-cancels
   └─ Later: tab orders included in the court-share charge (not built)
```

## Progress

### Backend — done

- [x] Types, flat storage, store delegation (`07f626a`)
- [x] Organiser routes with auth, validation, soft-delete (`07f626a`)
- [x] Public ordering with attendee/waitlist/cutoff checks (`3a09670`)
- [x] Status transition rules, player cancel (`87ceb86`)
- [x] Currency on drinks and socials (`48c3704`)
- [x] Vite proxy entry for `/badminton/drinks` (`395a819`)

### Frontend — done

Details: `docs/architecture/frontend-architecture.md` → Drinks UI.

- [x] Types mirrored in `client/src/types.ts` (`74e6d5d`, `991ac49`)
- [x] API client functions and minor-unit money formatting (`utils/money.ts`) (`b827ae4`)
- [x] React Query hooks: `useDrinkCatalog`, `useSocialDrinkMenu`, `useSocialDrinkOrders`, `usePublicDrinks` (`c2dd6fa`)
- [x] Catalog page at `/drinks`: `DrinkForm`, `DrinkCatalogTable`, `DrinkCatalogView`, `DrinkCatalogPage` (`6922b43`, `57f252b`)
- [x] Per-social menu in the dashboard panel: `Select` atom, `SocialDrinkMenu`, `SocialDrinksPanel` (`41ef1b4`, `6c95f8d`)
- [x] Per-social orders with totals and status actions: `DrinkOrderList`, `utils/drinkOrderStatus.ts` (`27656d8`)
- [x] Player ordering on the register page: `PublicDrinkOrder` (`4c30357`, `6a77dbf`)
- [x] Toppings as add-ons: server (`041217b`), client (`8418239`), `CheckboxGroup` and topping checkboxes (`ee6339e`, `a5c1dad`), drinks/toppings listed separately (`a0df553`)
- [x] Drinks page per social at `/drinks/:socialId` (Menu, Drink payments with "Mark all paid", Cost breakdown), replacing the dashboard panel section (`431a069`, `593193d`)
- [x] Per-attendee cost breakdown (social cost, drinks, total, owed): `utils/costBreakdown.ts`, `AttendeeCostBreakdown`; players see their own group's, using amounts from the registration lookup (`5e9683e`, `79dd403`)
- [x] Distributed socials show drinks only in "Your costs"; `PublicSocialInfo.pricingMode`
- [x] Cost breakdown tab removed from the drinks page: the Drink payments list already covers each attendee's drinks, and the social cost is tracked on the dashboard

Atomic Design rules apply (`FRONTEND_STANDARDS.md`): templates make no API calls, pages own data fetching and `setError`.

## Follow-ups

- **Frontend tests:** the client has no test runner. Components were checked by server-rendering them with sample data, and the API functions against a dev server; clicking through and hook behaviour were not automated. Adding Vitest + Testing Library would cover these.
- **Payment receivers:** drinks and the social cost can be paid to different people, but the app doesn't record who (e.g. name and PayID per social). Could be shown to players next to "Your costs".
- [x] **Social pricing in minor units + currency** (done 2026-12-13): court/tube/fixed prices and payment amounts are `…Minor` integers in the social's currency, so the breakdown always adds social cost and drinks. Legacy dollar data converts on read (`migrateMoney`, see `docs/architecture/storage.md`).
- **Currency picker for socials:** the UI is AUD-only. Choosing another currency needs a field on the social form (locked once anyone registers or drinks exist) and per-currency totals on the dashboard and debt page, which currently add across socials.
- **Tab orders → court-share charge:** design how `tab` orders are added to a payment's amount.
- **Stock limits** (`SocialDrink.stock`), deferred from v1.
- **Cross-instance concurrency:** drinks writes use the per-process write queue only. Two Lambda instances can overwrite each other's order writes; add a version check (as `Payment.version`) if this matters.
- **Multi-tenant plan** (`docs/plan/multi-tenant-migration.md`) moves public routes to `/:organizerId/:id/…`; the drinks public routes will need the same change.
- **Empty-file writes:** an organiser status PATCH on a missing order still writes an empty orders file for that social. Harmless.
