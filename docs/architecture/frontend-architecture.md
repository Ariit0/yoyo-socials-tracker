# Frontend Architecture

## Overview

The frontend is a **single-page React application** built with TypeScript and Vite. It provides three views — Dashboard, Debts, and Public Registration — without any routing library. Navigation is handled through the native `window.history` API, and all data is fetched from a Fastify backend via a lightweight fetch-based API client.

## Technology Choices

| Layer | Choice | Rationale |
|---|---|---|
| Framework | React 19+ with hooks | Component-based UI, rich ecosystem. Functional components with hooks are the standard pattern. |
| Build tool | Vite | Fast HMR during development, instant server start, and simple production builds. Chosen over Create React App for speed and modern tooling. |
| Styling | Plain CSS (`styles.css`) | No CSS-in-JS overhead. Utility classes and BEM-style naming keep styles predictable and easy to debug. |
| Routing | Native `pushState`/`popstate` | No need for `react-router` with only three routes. The custom approach is lighter and gives full control over navigation state. |
| HTTP client | Custom `fetch` wrapper | No axios or fetch-boost needed for a small API surface. The wrapper adds error handling and JSON parsing. |
| State management | React `useState` + `useEffect` | The app has a single source of truth (`socials` array in `App.tsx`). No Redux, Zustand, or React Query is necessary. |

## Project Structure

```
client/
├── index.html              # SPA entry point
├── vite.config.ts          # Vite config with dev proxy
├── src/
│   ├── index.tsx           # React root render (StrictMode)
│   ├── App.tsx             # App shell, routing, global state
│   ├── api.ts              # API client (fetch wrapper + endpoint functions)
│   ├── types.ts            # Frontend TypeScript types
│   ├── utils/
│   │   ├── format.ts       # Currency formatting, rounding, participant parsing
│   │   └── returnLink.ts   # Return-link URL building, #t= parsing, per-social token storage
│   ├── components/
│   │   ├── SocialForm.tsx       # Create new social session form
│   │   ├── SocialList.tsx       # Sessions table with expandable detail panels
│   │   ├── OwedSummary.tsx      # Dashboard summary widget (totals, balances)
│   │   ├── DebtPage.tsx         # Dedicated debt list page with stat cards
│   │   └── SelfRegisterPage.tsx # Public registration page (no auth required)
│   └── styles.css            # Global styles, layout, cards, tables
└── package.json
```

## Routing

### Approach: Native History API

The app uses `window.history.pushState` and `popstate` listeners instead of `react-router-dom`. This was chosen because:

1. **Only three routes** — Dashboard (`/`), Debts (`/debt`), and Registration (`/register` or `/register/:socialId`) — don't justify the bundle size and complexity of a routing library.
2. **Full control** — The custom `navigate()` function in `App.tsx` sets both the URL and React state in one callback, avoiding race conditions.
3. **Back/forward support** — The `popstate` listener keeps the React state in sync with the browser URL.

### Route Parsing

Two helper functions in `App.tsx` parse the current pathname:

```ts
function parseRoute(pathname: string): Route
// Returns 'dashboard' | 'debt' | 'register'

function parseRegisterRoute(pathname: string): { isRegisterRoute: boolean; socialId: string | null }
// Extracts optional :socialId from /register/:socialId
```

The `parseRegisterRoute` function handles both `/register` (general registration) and `/register/:socialId` (session-specific registration), decoding any URL-encoded characters in the ID.

### Navigation

```ts
const navigate = useCallback((route: Route, path: string) => {
  window.history.pushState({}, '', path);
  setCurrentRoute(route);
}, []);
```

Navigation buttons in the header use a `navLink` helper that passes the route key, display label, and URL path. The active route button receives a `primary` CSS class for visual highlighting.

## State Management

### Global State in `App.tsx`

All application state lives in the `App` component:

| State | Type | Purpose |
|---|---|---|
| `currentRoute` | `Route` | Which of the three views to render. |
| `socials` | `SocialSummary[]` | Full list of sessions with computed costs and payments. |
| `loading` | `boolean` | Loading indicator for the socials list. |
| `error` | `string \| null` | Global error banner content. |

The `socials` array is the single source of truth. Every mutation (create, update, delete, toggle paid) calls `loadSocials()` to refetch the latest data from the server. This **optimistic-update-then-revalidate** pattern is simple and reliable for the app's scale.

### Component-Level State

Each component manages its own local state:

- **`SocialForm`** — Form fields (name, date, costs, pricing mode, attendee names).
- **`SocialList`** / **`SocialDetailPanel`** — Expanded panel state, inline editing drafts, payment input fields.
- **`SelfRegisterPage`** — Registration form state, loading, and success/error messages.

### Data Flow

```
User action → Component state update → API call → loadSocials() refetch → All components re-render with fresh data
```

No caching layer (like React Query) is used because the data is small and changes are infrequent. The full refetch on every mutation ensures consistency.

## API Client (`api.ts`)

### Fetch Wrapper

```ts
export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T>
```

The wrapper:

1. Prepends `API_BASE` to the URL (empty string in dev, configurable in production).
2. Sends the request and checks `res.ok`.
3. Parses error responses intelligently — tries JSON `error` field first, falls back to raw text.
4. Throws a `Error` with a human-readable message.

### Endpoint Functions

| Function | Method | Endpoint |
|---|---|---|
| `listSocials()` | GET | `/socials` |
| `getPublicSocial(id)` | GET | `/socials/:id/public` |
| `createSocial(payload)` | POST | `/socials` |
| `updateSocial(id, payload)` | PATCH | `/socials/:id` |
| `deleteSocial(id)` | DELETE | `/socials/:id` |
| `addPayments(socialId, payload)` | POST | `/socials/:id/payments` |
| `selfRegisterForSocial(socialId, name, token?)` | POST | `/socials/:id/register` |
| `getMyRegistration(socialId, token)` | GET | `/socials/:id/registration` |
| `deletePaymentFromSocial(socialId, paymentId, token)` | DELETE | `/socials/:socialId/payments/:paymentId` |
| `issueReturnLink(socialId, paymentId)` | POST | `/socials/:socialId/payments/:paymentId/return-link` |
| `updatePayment(id, payload)` | PATCH | `/payments/:id` |
| `deletePayment(id)` | DELETE | `/payments/:id` |

### API Base URL Strategy

```ts
export const API_BASE = import.meta.env.VITE_API_URL || '';
```

- **Development**: `API_BASE` is `''`, so requests go to the Vite dev server (port 5173), which proxies them to the backend via Vite's `server.proxy` config.
- **Production**: `API_BASE` is set via the `VITE_API_URL` environment variable at build time, pointing to the deployed API URL.

## Component Tree

```
App
├── SelfRegisterPage          (when route === 'register')
└── app-container
    ├── header
    │   ├── h1 (title)
    │   ├── p (subtitle)
    │   └── nav (Dashboard / Debts buttons)
    ├── error-banner          (if error state)
    ├── OwedSummary           (dashboard only)
    └── main-grid
        ├── SocialForm
        └── SocialList        (dashboard only; hidden on /debt)
            └── SocialDetailPanel  (expanded per session)
```

### Component Responsibilities

| Component | Props | Key Features |
|---|---|---|
| `App` | — | Routing, global state, error handling, navigation bar. |
| `SelfRegisterPage` | `socialId: string \| null` | Public-facing registration; fetches session info, submits name to create a payment. Takes the return-link token from `#t=` (or `localStorage`), shows the private link, and lets the visitor add +1s and remove their own registrations. |
| `OwedSummary` | `socials`, `onTogglePaid`, `showDebtList` | Dashboard widget showing total owed/collected, per-person breakdown, and unpaid count. Hides debt list when `showDebtList` is true (used on `/debt` page). |
| `SocialForm` | `onCreated` | Full creation form with live cost preview, pricing mode toggle, and multi-attendee support. |
| `SocialList` | `socials`, `onChanged`, `onTogglePaid` | Table of sessions with expandable detail panels, icon-only action buttons (chevron, trash). |
| `SocialDetailPanel` | `social`, `onChanged`, `onTogglePaid` | Inline editing of note, pricing mode, costs, fixed price. Add/delete payments, toggle paid status. |
| `DebtPage` | `socials`, `onTogglePaid` | Dedicated debt view with stat cards (total owed, collected, profit) and full payment table. |

## Styling (`styles.css`)

### Design System

- **CSS custom properties** in `:root` define the colour scheme (light-only, system font stack).
- **`.app-container`** — Central column layout with `max-width: 1240px`, centred with `margin: 0 auto`. Used by all pages.
- **`.card`** — White background, subtle border, rounded corners, padding. Used for forms, summaries, and data panels.
- **`.main-grid`** — Two-column CSS grid for the dashboard (form + list side by side).
- **`.error-banner`** — Red background, full-width alert for error messages.

### Responsive Design

The CSS uses relative units (`rem`, `%`) and flexbox/grid layouts that adapt to screen size. The `main-grid` stacks vertically on narrow screens via media queries.

## Type Definitions (`types.ts`)

Frontend types mirror the server types but are defined independently to avoid sharing code between client and server bundles:

- **`PricingMode`**: `'distributed'` | `'fixed'`
- **`Payment`**: Individual payment record.
- **`SocialSummary`**: Full session data with computed financial fields.
- **`PublicSocialInfo`**: Minimal session data for public registration (no payment details).
- **`CreateSocialInput`** / **`UpdateSocialInput`**: Form input shapes for create and update operations.

## Utility Functions (`utils/format.ts`)

| Function | Purpose |
|---|---|
| `formatCurrency(amount)` | Formats a number as `$X.XX` with sign handling for negative amounts. |
| `roundCurrency(value)` | Rounds to 2 decimal places (mirrors server-side rounding). |
| `parseParticipantNames(input)` | Splits comma or newline-separated attendee names into an array. |

## Vite Configuration

The Vite dev server runs on port 5173 and proxies API requests to the Fastify backend on port 4000:

```ts
// vite.config.ts (simplified)
export default defineConfig({
  server: {
    proxy: {
      '/socials': 'http://localhost:4000',
      '/payments': 'http://localhost:4000',
    },
  },
});
```

This eliminates CORS issues during development and allows the frontend and backend to run simultaneously with a single `npm run dev` command (when orchestrated from the project root).

## Design Decisions Summary

### Why no routing library?

Three routes with simple path patterns don't warrant `react-router-dom`. The native History API provides everything needed: `pushState` for navigation, `popstate` for back/forward, and full control over the URL format.

### Why no state management library?

The app has a single data source (`socials` array) and infrequent mutations. React's built-in `useState` + full refetch on mutation is simpler than setting up Redux, Zustand, or React Query, and performs well with the current data volume.

### Why plain CSS?

No build-time CSS processing, no runtime CSS-in-JS overhead, and easy to reason about. The component count is small enough that CSS naming collisions are unlikely, and the BEM-style `.app-*`, `.card`, `.main-grid` classes provide a clear hierarchy.

### Why client-side types duplicated from server?

Keeping types in both bundles avoids the complexity of a shared package or code generation step. The types are simple and unlikely to diverge significantly — when they do, a simple copy-paste sync is sufficient.
