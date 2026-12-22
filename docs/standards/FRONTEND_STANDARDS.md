# Frontend Standards

## Table of Contents

1. [Component Architecture](#component-architecture)
2. [Atomic Design Levels](#atomic-design-levels)
3. [Dependency Rules](#dependency-rules)
4. [Naming Conventions](#naming-conventions)
5. [Props Patterns](#props-patterns)
6. [Data Flow](#data-flow)
7. [Barrel Exports](#barrel-exports)
8. [State Management](#state-management)
9. [API Integration](#api-integration)
10. [Design Tokens](#design-tokens)
11. [Code Style](#code-style)

---

## Component Architecture

The frontend follows **Atomic Design** principles to enforce separation of concerns and reusability.

```
client/src/
├── components/
│   ├── atoms/          # Single-purpose dumb UI elements
│   ├── molecules/      # Small composable pieces of atoms
│   ├── organisms/      # Domain-specific UI combining atoms + molecules
│   ├── templates/      # Presentational full-screen views (pure, zero business logic)
│   ├── shared/         # Cross-cutting utilities (ErrorBoundary)
├── pages/              # Thin wrappers with business logic (data fetching, state)
├── api.ts              # API client functions
├── types.ts            # Shared type definitions
├── hooks/              # React hooks (useSocials, etc.)
├── contexts/           # React contexts (ErrorStore, etc.)
├── utils/              # Pure utility functions
├── App.tsx             # Top-level app component
└── main.tsx            # Entry point
```

---

## Atomic Design Levels

### Atoms (`components/atoms/`)

Single-purpose, dumb UI elements. The smallest building blocks.

**Characteristics:**
- No imports from other `components/` subfolders
- Accept data and callbacks via props only
- No business logic, no API calls, no global stores
- Always include a `BoxVariant` type export if they have variants

**Examples:**
- `Box` — Styled container with variants (`card`, `note`, `preview`, `stat`, `plain`)
- `TextArea` — Controlled textarea with `onChange` callback
- `Typography` — Semantic text element with consistent heading styles and spacing control
- `Badge` — Pricing mode indicator with `white-space: nowrap` to prevent line breaks
- `Icon` — Decorative Material Symbols icon (`aria-hidden`), always beside a text label
- `ShuttleMascot` — The app mascot, a shuttlecock with legs (SVG, decorative): `motion="running"` runs in place, `"idle"` runs only while it or its parent is hovered; still under reduced motion

### Molecules (`components/molecules/`)

Small composable pieces built from atoms.

**Characteristics:**
- Import only from `atoms/` (never from `organisms/`, `templates/`, or `pages/`)
- Accept callbacks as props but never make API calls directly
- May accept `onLogin`-style callbacks for user actions
- Should be reusable across multiple templates/pages

**Examples:**
- `LoginForm` — Username/password form with `onLogin` callback
- `AuthExpiredModal` — Session expired modal wrapping `LoginForm`
- `ErrorBanner` — Dismissible error notification
- `List` — Compound component for row lists: `<List>`, `<List.Header count first>` (group divider), `<List.Item onClick className>` (a clickable item is a `Button` variant `row` with a chevron, so its content must be spans, not `Box`). Organisms add their own row layout class (e.g. `DrinkSocialList`)
- `TabBar` — Row of tab buttons; the active tab is the highlighted one
- `ShuttleLoader` — Loading indicator: a running `ShuttleMascot` over a label (`role="status"`)

### Organisms (`components/organisms/`)

Domain-specific UI combining atoms + molecules.

**Characteristics:**
- Import from `atoms/` and `molecules/`
- Receive data and callbacks via props
- May contain simple presentational logic (e.g., conditional rendering based on data)
- Domain-aware (understands the badminton social context)

**Examples:**
- `SocialForm` — Create new badminton social form
- `SocialList` — Table/list of social sessions with expandable details
- `OwedSummary` — Debt summary cards and optional debtor list

### Templates (`components/templates/`)

Presentational full-screen views with **zero business logic**.

**Characteristics:**
- Import from `atoms/`, `molecules/`, and `organisms/`
- Receive all data and callbacks as props (no direct API calls)
- Use slot props (`header`, `sidebar`, `children`) for composition
- May contain presentational layout logic only
- **Never** call `api.ts` functions or use hooks that fetch data

**Examples:**
- `DebtSummary` — Pure debt table/cards from computed data
- `SelfRegisterView` — Pure registration UI with props

### Pages (`pages/`)

Thin wrappers that handle data fetching, state management, and compose templates/molecules.

**Characteristics:**
- Import from `templates/`, `organisms/`, `molecules/`, `api/`, `hooks/`, `types/`
- Use React Query hooks or direct API calls for data fetching
- Manage local state (useState, useReducer)
- Compose templates/molecules with fetched/derived data
- Handle routing, auth, and user interactions

**Examples:**
- `LoginPage` — Calls `login()` API, composes `LoginForm`
- `DebtPage` — Computes debt data from socials, composes `DebtSummary`
- `SelfRegisterPage` — Fetches social data via API, composes `SelfRegisterView`
- `DrinkCatalogPage` — Uses `useDrinkCatalog`, composes `DrinkCatalogView`
- `SocialDrinksPage` — Uses the menu, catalog and orders hooks, composes `SocialDrinksView` with organisms in its slots

**Slots for composed content:** when an organism or template needs content built from data it can't fetch (they never call hooks that fetch), give it a slot prop and let the page fill it. Examples: `SelfRegisterView`'s `costsSection` / `drinksSection`, and `SocialDrinksView`'s tab sections. A page-level component in `pages/` can own hooks for a slot when needed.

### Shared (`components/shared/`)

Cross-cutting utilities used across the app.

**Examples:**
- `ErrorBoundary` — React error boundary that pushes errors to ErrorStore

---

## Dependency Rules

```
atoms ← molecules ← organisms ← templates ← App.tsx
                ↑
              pages (composes templates + organisms + molecules)
```

| Level | Can Import From |
|-------|----------------|
| **Atoms** | Nothing from `components/` |
| **Molecules** | `atoms/` |
| **Organisms** | `atoms/`, `molecules/` |
| **Templates** | `atoms/`, `molecules/`, `organisms/` |
| **Pages** | `templates/`, `organisms/`, `molecules/`, `api/`, `hooks/`, `types/`, `contexts/`, `utils/` |
| **App.tsx** | `pages/`, `organisms/`, `molecules/`, `shared/`, `hooks/`, `api/` |

**Rules:**
- **Never** break this chain (no upward imports)
- **Pages** may import from `api/`, `hooks/`, `types/` directly
- **Templates** must never call API functions
- **Atoms** must never import any component

---

## Naming Conventions

| Level | Suffix Pattern | Example |
|-------|---------------|---------|
| Atoms | Base name | `Box`, `TextArea` |
| Molecules | Base name + role | `LoginForm`, `AuthExpiredModal` |
| Organisms | Domain name | `SocialForm`, `SocialList`, `OwedSummary` |
| Templates | `View` or `Summary` suffix | `SelfRegisterView`, `DebtSummary` |
| Pages | Page name (no suffix) | `LoginPage`, `DebtPage`, `SelfRegisterPage` |

**File naming:** kebab-case (`SelfRegisterView.tsx`, `ErrorBanner.tsx`)
**Component naming:** PascalCase (`SelfRegisterView`, `ErrorBanner`)

---

## Props Patterns

### Callback Props

Use `on` prefix for callbacks:

```tsx
interface LoginFormProps {
  onLogin: (username: string, password: string) => Promise<void>;
}
```

### Data Props

Pass data as typed interfaces, not individual props:

```tsx
interface DebtSummaryProps {
  totalOwedMinor: number;
  totalCollectedMinor: number;
  debtors: PersonBalance[];
  onTogglePaid: (payment: Payment) => Promise<void>;
  onBack: () => void;
}
```

### Slot Props (Templates)

Use `children` or named slot props for composition:

```tsx
interface PageTemplateProps {
  header: React.ReactNode;
  sidebar?: React.ReactNode;
  children: React.ReactNode;
}
```

---

## Data Flow

```
User Action → Page → API Call → React Query Cache → Page State → Template → Atom
                                                      ↑
                                              Molecules (pure callbacks)
```

1. **User interacts** with a template or molecule
2. **Callback fires** into the page component
3. **Page calls API** via `api.ts` or React Query mutations
4. **React Query** updates cache and triggers re-renders
5. **Page passes data** down to templates/organisms
6. **Templates pass data** to molecules/atoms
7. **Atoms render** pure UI

---

## Barrel Exports

Each subfolder has an `index.ts` for clean imports:

```tsx
// Import from barrel, not direct file paths
import { Box, Badge, TextArea } from './components/atoms';
import { LoginForm, AuthExpiredModal } from './components/molecules';
import { SocialForm, SocialList, OwedSummary } from './components/organisms';
import { DebtSummary, SelfRegisterView } from './components/templates';
import { ErrorBoundary } from './components/shared';
import { LoginPage, DebtPage, SelfRegisterPage } from './pages';
```

**Rules:**
- Use barrel exports for imports **within** the `client/src/` tree
- Direct relative imports are fine for imports **within** a single file
- **No top-level** `components/index.ts` barrel — always import from the specific subfolder
- Always re-export types with `export type { ... }` to avoid circular dependency issues

---

## State Management

### Local State
Use `useState` for component-local UI state (form inputs, loading, errors).

### Server State
Use React Query (`useQuery`, `useMutation`) for API data. Defined in `hooks/useSocials.ts`.

### Global State
Use React Context (`contexts/ErrorStore.ts`) sparingly — only for cross-cutting concerns like error handling.

**Rules:**
- **Never** use global stores in atoms or molecules
- **Never** use global stores in templates
- Pages may use context consumers
- Keep state as close to the component that needs it as possible

---

## API Integration

- All API calls go through `api.ts` — never call `fetch` or `axios` directly in components
- Use the `isAuthExpired()` flag to detect 401 responses and show `AuthExpiredModal`
- Use `setAuthToken()` to store tokens after login
- Use `clearAuthExpired()` to reset the auth flag after re-login
- Use dynamic `import('../../api')` inside molecules when API calls are needed (e.g., `AuthExpiredModal`)

### Vite Dev Proxy

Every new `/badminton/*` backend route must have a matching proxy entry in `client/vite.config.ts`. Without it, requests from the Vite dev server will return 404 instead of being forwarded to `localhost:4000`.

**Checklist when adding a new backend route:**
1. Register the route in `server/src/index.ts` (if not already done by the route file)
2. Add the proxy path to `client/vite.config.ts`
3. Update `AGENTS.md` → "Vite proxy" section to reflect the new paths
4. Update the quick commands comment in `AGENTS.md` if listing proxy paths

---

## Design Tokens

All colors, spacing, and other visual primitives go through the design token system.
See **[DESIGN_TOKENS.md](DESIGN_TOKENS.md)** for the full specification.

**Quick rules:**
- Import `color` from `../../styles/tokens` for inline styles or cross-app sharing
- Use `var(--color-*)` in CSS stylesheets
- Never hardcode hex values in components or stylesheets
- When adding a new color, add it to `tokens.ts` first, then mirror in `:root`

---

## Code Style

### React Components

```tsx
import React from 'react';

interface MyComponentProps {
  value: string;
  onChange: (value: string) => void;
}

const MyComponent: React.FC<MyComponentProps> = ({ value, onChange }) => {
  // Component body
};

export default MyComponent;
```

### TypeScript

- Always type props interfaces explicitly
- Use `interface` over `type` for component props
- Use `React.ReactNode` for slot content
- Use `React.FormEvent` for form event handlers
- Use `React.ChangeEvent<HTMLInputElement>` for input handlers when needed
- **Avoid type casts (`value as T`); never use `as any`.** Use annotations, type guards, `unknown` + narrowing, or `satisfies` instead. `as const` is allowed. See [BACKEND_STANDARDS.md → No Type Casts](BACKEND_STANDARDS.md#no-type-casts) for the full rule and alternatives.

### Imports

- Group imports: React → External → Internal (api, types, components)
- Use relative paths from the current file
- No trailing commas in import lists
- One blank line between import groups

### Testing

- Atoms and molecules: unit test with isolated props
- Organisms: integration test with mocked API
- Templates: snapshot test (pure rendering)
- Pages: integration test with mocked React Query

---

## Future: Features Folder

When the app grows beyond a single domain, add a `features/` folder for domain-specific components:

```
client/src/
├── components/
│   ├── atoms/          # Generic UI primitives
│   ├── molecules/      # Generic composable pieces
│   ├── organisms/      # Generic domain UI
│   ├── templates/      # Generic presentational views
│   └── shared/         # Cross-cutting utilities
├── features/           # Domain-specific components
│   ├── auth/           # Auth-specific molecules/organisms
│   ├── payments/       # Payment-specific components
│   └── analytics/      # Analytics-specific components
├── pages/              # Thin wrappers (composes everything)
└── ...
```

**Rules for features:**
- Keep generic UI in `atoms/` through `organisms/`
- Move domain-specific components to `features/`
- Features can import from `components/` but not vice versa
- Pages compose from both `components/` and `features/`
