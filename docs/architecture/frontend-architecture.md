# Frontend Architecture

## Overview

The frontend is a **single-page React application** built with TypeScript and Vite. It has four organiser views (Dashboard, Debts, Drinks, Login) and one public view (Registration, which also hosts drink ordering). Routing is hand-rolled on the native `window.history` API. Server state lives in React Query; all requests go through a small fetch-based API client.

Component rules (Atomic Design, dependency direction, no raw elements, error routing) are in [`FRONTEND_STANDARDS.md`](../standards/FRONTEND_STANDARDS.md); colours come from [`DESIGN_TOKENS.md`](../standards/DESIGN_TOKENS.md).

## Technology Choices

| Layer | Choice | Rationale |
|---|---|---|
| Framework | React 19 with hooks | Functional components only. |
| Build tool | Vite | Fast HMR, simple production builds, dev proxy to the API. |
| Server state | TanStack React Query v5 | Caching, refetching and optimistic updates with rollback (`hooks/`). |
| Client state | `useState` + small module stores | `contexts/ErrorStore.ts` (error banner) and `contexts/ToastStore.tsx` (toasts with Undo). |
| Routing | Native `pushState`/`popstate` | Five routes with simple patterns; see [Routing](#routing). |
| HTTP client | `fetch` wrapper (`api.ts`) | Adds the bearer token, JSON handling and readable errors. |
| Styling | Plain CSS (`styles.css`) + tokens (`styles/tokens.ts`) | No CSS-in-JS; inline styles use `color` tokens. |

## Project Structure

```
client/src/
├── index.tsx                 # React root (StrictMode)
├── App.tsx                   # Routing, auth state, nav, dashboard composition
├── api.ts                    # fetchJson + one function per endpoint
├── types.ts                  # Client copies of server types
├── styles.css, styles/tokens.ts
├── contexts/
│   ├── ErrorStore.ts         # setError / useErrorBanner (pages only)
│   └── ToastStore.tsx        # addToast (optional Undo), ToastProvider
├── hooks/
│   ├── useSocials.ts         # Socials query + mutations (useDashboard)
│   └── useDrinks.ts          # Drinks catalog, menu, orders, public ordering
├── utils/
│   ├── format.ts             # Float-dollar formatting for court/payment money
│   ├── money.ts              # Minor-unit money by currency (drinks)
│   ├── drinkOrderStatus.ts   # Client mirror of the order transition rules
│   └── returnLink.ts         # Return-link URL, #t= parsing, per-social token storage
├── components/
│   ├── atoms/                # Badge, Box, Button, Input, Modal, RadioSelect, Select, TextArea, Typography
│   ├── molecules/            # AuthExpiredModal, DrinkForm, ErrorBanner, LoginForm
│   ├── organisms/            # DrinkCatalogTable, DrinkOrderList, OwedSummary, PublicDrinkOrder,
│   │                         # SocialDrinkMenu, SocialForm, SocialList
│   ├── templates/            # DebtSummary, DrinkCatalogView, SelfRegisterView
│   └── shared/               # ErrorBoundary
└── pages/                    # DebtPage, DrinkCatalogPage, LoginPage, SelfRegisterPage, SocialDrinksPanel
```

Every `components/` subfolder and `pages/` has its own `index.ts` barrel; there is no top-level `components/index.ts`.

## Routing

`App.tsx` parses `window.location.pathname`:

| Path | Route | Auth | Renders |
|---|---|---|---|
| `/` | `dashboard` | ✓ | `OwedSummary`, `SocialForm`, `SocialList` (each expanded social also shows `SocialDrinksPanel`) |
| `/debt` | `debt` | ✓ | `DebtPage` |
| `/drinks` | `drinks` | ✓ | `DrinkCatalogPage` |
| `/register`, `/register/:socialId` | `register` | — | `SelfRegisterPage` (registration + drink ordering) |
| any, signed out | `login` | — | `LoginPage` |

`navigate(route, path)` pushes the URL and sets the route in one call; a `popstate` listener keeps back/forward in sync. Header buttons use a `navLink` helper that highlights the active route.

The return link `/register/:socialId#t=…` carries the player's token in the URL fragment. `SelfRegisterPage` reads it once (StrictMode-safe via a ref), moves it to `localStorage` and strips it from the address bar.

In production CloudFront serves `index.html` for 403/404, so deep links like `/drinks` load the app.

## Data Flow

```
pages/            → hooks (React Query) → api.ts → /badminton/...
  ↓ props
templates/organisms/molecules/atoms  (no API calls, no setError)
```

- **Pages** own data and side effects: they call hooks, route errors to `setError`, show toasts, and pass data and callbacks down.
- **`SocialDrinksPanel`** is a page-level container rendered through `SocialList`'s `renderDetailExtras` slot, so the organism never fetches. It mounts only while a social is expanded.
- **Slots** keep templates presentational: `SelfRegisterView` takes `drinksSection`, which the page fills with `PublicDrinkOrder`.

### React Query keys

| Key | Hook | Notes |
|---|---|---|
| `['socials']` | `useDashboard` | Optimistic updates with rollback |
| `['drinks', 'catalog']` | `useDrinkCatalog` | |
| `['drinks', 'menu', socialId]` | `useSocialDrinkMenu` | |
| `['drinks', 'orders', socialId]` | `useSocialDrinkOrders` | Polls every 30s |
| `['drinks', 'public', socialId, 'menu']` | `usePublicDrinks` | |
| `['drinks', 'public', socialId, 'orders', token]` | `usePublicDrinks` | Disabled without a token |

Drinks updates, soft-deletes, status changes and cancels are optimistic with rollback; creates append the server's item (the server assigns IDs). Soft-deleted drinks are restored through an Undo toast, because list endpoints omit deleted items.

## API Client (`api.ts`)

`fetchJson(url, init)`:

1. Prepends `API_BASE` (`import.meta.env.VITE_API_URL`, empty in dev so the Vite proxy is used).
2. Adds `Authorization: Bearer …` when signed in, and `Content-Type` for bodies.
3. On a non-2xx response, throws an `Error` with the server's `error` message; a 401 on a non-public path sets the auth-expired flag (`AuthExpiredModal`).

Public routes that act on a player send `X-Registration-Token` (see [security.md](security.md#return-links-registration-tokens)).

### Endpoint functions

| Function | Method | Endpoint |
|---|---|---|
| `listSocials()` | GET | `/socials` |
| `getPublicSocial(id)` | GET | `/socials/:id/public` |
| `createSocial(payload)` | POST | `/socials` |
| `updateSocial(id, payload)` / `softDeleteSocial(id, deletedUTC)` | PATCH | `/socials/:id` |
| `addPayments(socialId, payload)` | POST | `/socials/:id/payments` |
| `selfRegisterForSocial(socialId, name, token?)` | POST | `/socials/:id/register` |
| `getMyRegistration(socialId, token)` | GET | `/socials/:id/registration` |
| `deletePaymentFromSocial(socialId, paymentId, token)` | DELETE | `/socials/:socialId/payments/:paymentId` |
| `issueReturnLink(socialId, paymentId)` | POST | `/socials/:socialId/payments/:paymentId/return-link` |
| `updatePayment(id, payload)` | PATCH | `/payments/:id` |
| `deletePayment(id)` | DELETE | `/payments/:id` |
| `toggleAttendance(paymentId, attended)` | PATCH | `/attendances/:paymentId` |
| `listCatalogDrinks()` / `createCatalogDrink(input)` | GET / POST | `/drinks/catalog` |
| `updateCatalogDrink(id, input)` | PATCH | `/drinks/catalog/:id` |
| `listSocialMenu(socialId)` / `addMenuDrink(socialId, input)` | GET / POST | `/drinks/socials/:socialId/menu` |
| `updateMenuDrink(socialId, drinkId, input)` | PATCH | `/drinks/socials/:socialId/menu/:drinkId` |
| `copySocialMenu(socialId, fromSocialId, replace?)` | POST | `/drinks/socials/:socialId/menu/copy` |
| `listSocialOrders(socialId)` | GET | `/drinks/socials/:socialId/orders` |
| `updateOrderStatus(socialId, orderId, status)` | PATCH | `/drinks/socials/:socialId/orders/:orderId` |
| `getPublicMenu(socialId)` | GET | `/drinks/public/:socialId/menu` |
| `listMyOrders(socialId, token)` / `placeOrder(socialId, token, input)` | GET / POST | `/drinks/public/:socialId/orders` |
| `cancelMyOrder(socialId, token, orderId)` | PATCH | `/drinks/public/:socialId/orders/:orderId` |

All paths are under `/badminton`. The Vite dev server proxies `/badminton/{auth,socials,payments,attendances,drinks}` to `localhost:4000` (`vite.config.ts`).

## Drinks UI

| Where | Components | What it does |
|---|---|---|
| `/drinks` | `DrinkCatalogPage` → `DrinkCatalogView` → `DrinkForm`, `DrinkCatalogTable` | Global catalog: add (name, price, currency, drink/topping), edit inline, remove with Undo |
| Expanded social (dashboard) | `SocialDrinksPanel` → `SocialDrinkMenu`, `DrinkOrderList` | Menu: add from catalog (same currency, not already on it), custom drinks, copy another social's menu. Orders: totals, grouped by attendee, status buttons per the transition rules (refund confirms) |
| `/register/:socialId` | `SelfRegisterPage` → `PublicDrinkOrder` (via `drinksSection`) | Shown once the social has a menu. Players order for people in their own return-link group ("Ordering for"), choose tab or pay at the session, and cancel open orders until the date passes |

Money in the drinks UI is integer minor units plus an ISO 4217 code: `formatMinor` displays it and `parseMajorToMinor` parses typed prices from the string (no float arithmetic). Court/payment money is still float AUD via `formatCurrency` (migration tracked in the drinks plan).

## Type Definitions (`types.ts`)

Client types are copied from `server/src/types.ts` rather than shared, to keep the bundles independent. Server-only fields (such as `Payment.registrationTokenHash`) are never mirrored.

- Socials: `SocialSummary`, `PublicSocialInfo`, `CreateSocialInput`, `UpdateSocialInput`, `PricingMode`
- Payments: `Payment`, `Attendance`
- Registration: `SelfRegisterResponse`, `MyRegistration`, `ReturnLinkResponse`
- Drinks: `CatalogDrink`, `SocialDrink`, `DrinkOrder`, `DrinkKind`, `DrinkOrderStatus`

## Design Decisions

### Why no routing library?

Five routes with simple patterns don't warrant `react-router`. The History API gives `pushState` for navigation and `popstate` for back/forward. The drinks plan originally proposed React Router v7; it was decided (2026-12-13) to extend the existing routing instead and revisit as a separate refactor.

### Why React Query?

Several independent server resources (socials, catalog, per-social menus and orders, a player's orders) need caching, background refetching and optimistic updates with rollback. React Query provides these without a global store.

### Why plain CSS?

No build-time CSS processing or runtime CSS-in-JS. Colours go through design tokens so they stay consistent.

### Why are client types duplicated from the server?

It avoids a shared package or code generation. When a server type changes, update `client/src/types.ts` in the same change.
