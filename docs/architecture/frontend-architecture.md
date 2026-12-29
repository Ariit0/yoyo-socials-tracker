# Frontend Architecture

## Overview

The frontend is a **single-page React application** built with TypeScript and Vite. It has five organiser views (Dashboard, Debts, Drinks catalog, a Drinks page per social, Login) and one public view (Registration, which also hosts drink ordering and the player's own costs). Routing is hand-rolled on the native `window.history` API. Server state lives in React Query; all requests go through a small fetch-based API client.

Component rules (Atomic Design, dependency direction, no raw elements, error routing) are in [`FRONTEND_STANDARDS.md`](../standards/FRONTEND_STANDARDS.md); colours come from [`DESIGN_TOKENS.md`](../standards/DESIGN_TOKENS.md).

## Technology Choices

| Layer | Choice | Rationale |
|---|---|---|
| Framework | React 19 with hooks | Functional components only. |
| Build tool | Vite | Fast HMR, simple production builds, dev proxy to the API. |
| Server state | TanStack React Query v5 | Caching, refetching and optimistic updates with rollback (`hooks/`). |
| Client state | `useState` + small module stores | `contexts/ErrorStore.ts` (error banner), `contexts/ToastStore.tsx` (toasts with Undo) and `contexts/ThemeContext.tsx` (the applied theme; see `docs/standards/DESIGN_TOKENS.md` → Themes). |
| Routing | React Router v7 (`react-router`, declarative mode) | `<BrowserRouter>` + `<Routes>` in `App.tsx`; see [Routing](#routing). |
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
│   ├── drinkOrderStatus.ts   # Client mirror of the order transition rules; order totals and labels
│   ├── costBreakdown.ts      # Per-attendee social cost + drinks + total (pure)
│   ├── calendar.ts           # Google Calendar fallback links, isInAppBrowser hint, date helpers, payment reminder timing
│   ├── paymentReminder.ts    # "Pay for …" reminder event text from a player's costs
│   ├── installedApp.ts       # Installed (home screen) app: detection, last session, pasted links
│   └── returnLink.ts         # Return-link URL, #t= parsing, per-social token storage
├── components/
│   ├── atoms/                # Badge, Box, Button, CalendarLink, CheckboxGroup, Icon, Input, Modal, RadioSelect, Select, ShuttleMascot, TextArea, Typography
│   ├── molecules/            # AuthExpiredModal, DrinkForm, DrinksSectionTabs, ErrorBanner, List, LoginForm, OpenSessionLink, ShuttleLoader, TabBar, ThemePicker, VersionFooter
│   ├── organisms/            # AttendeeCostBreakdown, DrinkCatalogTable, DrinkOrderList, OwedSummary,
│   │                         # PublicDrinkOrder, SocialDrinkMenu, SocialForm, SocialList
│   ├── templates/            # DebtSummary, DrinkCatalogView, SelfRegisterView, SocialDrinksView
│   └── shared/               # ErrorBoundary
└── pages/                    # DebtPage, DrinkCatalogPage, DrinkSocialsPage, LoginPage, SelfRegisterPage, SocialDrinksPage
```

Every `components/` subfolder and `pages/` has its own `index.ts` barrel; there is no top-level `components/index.ts`.

## Routing

`App.tsx` declares the routes with React Router v7, chosen by the signed-in role (`getAuthRole()`, read from the token):

- **Signed out:** every path but `/register` renders `LoginPage`, so logging in keeps the page.
- **Admin:** `OrganiserLayout` (header, nav, `useDashboard()`) passes the dashboard data to child routes through `<Outlet context>` (`useDashboardContext()`).
- **Drinks-only login:** `DrinksLayout` has only the Drinks nav and the drinks routes; any other path redirects to `/drinks`. It never calls `useDashboard()` (the server refuses `GET /socials` for this role): the drinks pages load their socials from `GET /drinks/socials` (`useDrinkSocials()`) for both roles.

| Path | Route element | Auth | Renders |
|---|---|---|---|
| `/` | `DashboardRoute` | admin | `OwedSummary`, `SocialForm`, `SocialList` (each expanded social has a Drinks bar with "Manage drinks" under Pricing) |
| `/debt` | `DebtRoute` | admin | `DebtPage` |
| `/drinks` | `DrinkSocialsRoute` | admin, drinks | `DrinkSocialsPage`: Drinks → Socials, every social (upcoming, then past) with a drinks summary (menu size, drinks and people, paid / to pay, to make; no money) |
| `/drinks/catalog` | `DrinkCatalogRoute` | admin, drinks | `DrinkCatalogPage`: Drinks → Catalog (the shared catalog; star = default drink) |
| `/drinks/:socialId` | `SocialDrinksRoute` | admin, drinks | `SocialDrinksPage` (Drink payments, Prep and Menu tabs, opening on Drink payments; Prep is the drink maker's queue: tick drinks off as made, separate from payment) |
| `/register/:socialId?` | `RegisterRoute` | — | `SelfRegisterPage` (registration + drink ordering) |
| `/start` | `StartRoute` | — | Launch page of the installed app: redirects to the player's last session, or `/` |
| any other path | — | signed in | Redirects to `/` (admin) or `/drinks` (drinks-only login) |
| any path but `/register`, signed out | — | — | `LoginPage` |

Route elements in `App.tsx` are thin adapters: they read params (`useParams`) and `useNavigate()` and pass plain props and callbacks to pages, so pages and templates don't depend on the router. Header buttons highlight with `useMatch` (Drinks stays highlighted on a social's drinks page). `ScrollToTop` scrolls up on forward navigation but keeps the position on back/forward. Logging in, including from the auth-expired modal, keeps the current page.

The return link `/register/:socialId#t=…` carries the player's token in the URL fragment. `SelfRegisterPage` reads it once (StrictMode-safe via a ref), moves it to `localStorage` and strips it from the address bar with `history.replaceState`, keeping `history.state` (React Router's entry key).

In production CloudFront serves `index.html` for 403/404, so deep links like `/drinks` load the app.

## Installed App

`public/manifest.json` makes the site installable. There is no service worker: nothing is cached for offline use.

- **One app for both roles.** It always launches at `/start`: signed in goes to `/`; signed out goes to the last session opened on this device (`lastPlayerSession` in `localStorage`, only recorded while signed out), else the login page.
- **iPhone storage is separate** from Safari's, and links open in Safari. So in the installed app the login page also has a "paste your session link" form, and the register page has a button leading to it.
- **Return-link tokens never go in the manifest.** Android may send the manifest to Google to build the app package.

## Data Flow

```
pages/            → hooks (React Query) → api.ts → /badminton/...
  ↓ props
templates/organisms/molecules/atoms  (no API calls, no setError)
```

- **Pages** own data and side effects: they call hooks, route errors to `setError`, show toasts, and pass data and callbacks down.
- **Slots** keep organisms and templates presentational: `SelfRegisterView`'s `costsSection` and `drinksSection`, and `SocialDrinksView`'s `menuSection` and `paymentsSection`, which the pages fill with organisms.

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
| `/drinks` (Socials) | `DrinkSocialsPage` → `DrinkSocialsView` → `DrinksSectionTabs`, `DrinkSocialList` (on `List`) | Socials | Catalog tabs (`TabBar`). Each social, upcoming then past (`List.Header`), as a clickable row (`List.Item`), with a counts-only summary from `GET /drinks/socials` (menu size, drinks and people, paid / to pay, to make) |
| `/drinks/catalog` (Catalog) | `DrinkCatalogPage` → `DrinkCatalogView` → `DrinksSectionTabs`, `DrinkForm`, `DrinkCatalogTable` | Global catalog, drinks and toppings listed separately: add (name, price, currency, drink/topping), edit inline, remove with Undo |
| `/drinks/:socialId` → Drink payments | `SocialDrinksPage` → `SocialDrinksView` → `DrinkOrderList` | Tracked apart from the social cost, since drinks may be paid to someone else. Totals, orders grouped by attendee, bold names with a line between people, a paid/unpaid icon toggle like the attendee list (un-marking restores tab or pay in person), then a refund icon on paid orders (confirms) or an ✕ to cancel open ones (the order is then hidden, with an Undo toast), "Mark all paid" per attendee |
| `/drinks/:socialId` → Menu | `SocialDrinkMenu` | Drinks and toppings (add-ons) in separate sections. Checkboxes with Select all / Deselect all to remove several at once (one Undo for all) or add several from the catalog (same currency, not already on it); each drink is its own request, one at a time. Custom drinks, copy another social's menu |
| `/register/:socialId` | `SelfRegisterPage` → `AttendeeCostBreakdown` (via `costsSection`), `PublicDrinkOrder` (via `drinksSection`) | Two columns once there are costs or a menu: sign-up and attendees on the left; "Your costs" then drinks on the right (stacked first below 980px). "Your costs" (`AttendeeCostBreakdown`, `utils/costBreakdown.ts`: social cost, drinks, total, still owed, each with a plain paid/owed line) has a "Remind me to pay" link to the API's `payment-reminder.ics` (plus a Google Calendar link for everyone, which works where .ics files don't: Google Calendar on Android, chat apps' built-in browsers), with an alert at the start (10:00 AM 3 days after the session, never in the past; amounts owed but no private link in the event; shown while anything is unpaid, also for distributed socials with no drinks) and covers the visitor's group (amounts from the registration lookup; drinks only for distributed socials, hidden when there are none). Ordering, shown once the social has a menu: one drink plus topping checkboxes, for people in the visitor's group ("Ordering for"), tab or pay at the session, cancel open orders with an ✕ until the date passes (cancelled orders are hidden) |

All money in the UI is integer minor units plus an ISO 4217 code (`utils/money.ts`): `formatMinor` displays it, `parseMajorToMinor` parses typed prices from strings (no float arithmetic) and `majorToMinor` converts number inputs (the create-social form). Format a social's amounts with `social.currency`; cross-social totals (dashboard, debt page) use `DEFAULT_CURRENCY`, as every social is AUD for now.

## Type Definitions (`types.ts`)

Client types are copied from `server/src/types.ts` rather than shared, to keep the bundles independent. Server-only fields (such as `Payment.registrationTokenHash`) are never mirrored.

- Socials: `SocialSummary`, `PublicSocialInfo`, `CreateSocialInput`, `UpdateSocialInput`, `PricingMode`
- Payments: `Payment`, `Attendance`
- Registration: `SelfRegisterResponse`, `MyRegistration`, `ReturnLinkResponse`
- Drinks: `CatalogDrink`, `SocialDrink`, `DrinkOrder`, `OrderTopping`, `DrinkKind`, `DrinkOrderStatus`

## Design Decisions

### Why React Router?

Routing started as hand-rolled `pushState`/`popstate` with regex path parsing. It moved to React Router v7 (2026-12-13) as routes grew params and a shared signed-in layout: declared routes replace the parsers, `<Outlet context>` shares the dashboard data, and unknown paths redirect instead of silently showing the dashboard. Declarative mode (no data routers or loaders) keeps data fetching in React Query.

### Why React Query?

Several independent server resources (socials, catalog, per-social menus and orders, a player's orders) need caching, background refetching and optimistic updates with rollback. React Query provides these without a global store.

### Why plain CSS?

No build-time CSS processing or runtime CSS-in-JS. Colours go through design tokens so they stay consistent.

### Why are client types duplicated from the server?

It avoids a shared package or code generation. When a server type changes, update `client/src/types.ts` in the same change.
