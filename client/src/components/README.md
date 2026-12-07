# Component Architecture

## Directory Structure

```
client/src/
├── components/
│   ├── atoms/          # Single-purpose dumb UI elements
│   ├── molecules/      # Small composable pieces of atoms
│   ├── organisms/      # Domain-specific UI combining atoms + molecules
│   ├── templates/      # Presentational full-screen views (pure, zero business logic)
│   ├── shared/         # Cross-cutting utilities (ErrorBoundary)
│   └── README.md       # This file
├── pages/              # Thin wrappers with business logic (data fetching, state)
│   └── index.ts        # Barrel export
├── api.ts              # API client functions
├── types.ts            # Type definitions
├── hooks/              # React hooks (useSocials, etc.)
├── contexts/           # React contexts (ErrorStore, etc.)
├── utils/              # Pure utility functions
├── App.tsx             # Top-level app component
└── main.tsx            # Entry point
```

## Atomic Design Levels

### Atoms (`components/atoms/`)
Single-purpose, dumb UI elements. No imports from other component folders.

- `Box` — Styled container with variants (`card`, `note`, `preview`, `stat`, `plain`)
- `TextArea` — Controlled textarea with onChange callback

### Molecules (`components/molecules/`)
Small composable pieces built from atoms. May accept callbacks as props but never make API calls directly.

- `LoginForm` — Username/password form with onLogin callback
- `AuthExpiredModal` — Session expired modal that wraps LoginForm
- `ErrorBanner` — Dismissible error notification

### Organisms (`components/organisms/`)
Domain-specific UI combining atoms + molecules. Receive data and callbacks via props.

- `SocialForm` — Create new badminton social form
- `SocialList` — Table/list of social sessions with expandable details
- `OwedSummary` — Debt summary cards and optional debtor list

### Templates (`components/templates/`)
Presentational full-screen views with **zero business logic**. They receive all data and callbacks as props.

- `DebtSummary` — Pure debt table/cards from computed data
- `SelfRegisterView` — Pure registration UI with props

### Pages (`pages/`)
Thin wrappers that handle data fetching, state management, and compose templates/molecules.

- `LoginPage` — Calls `login()` API, composes `LoginForm`
- `DebtPage` — Computes debt data from socials, composes `DebtSummary`
- `SelfRegisterPage` — Fetches social data via API, composes `SelfRegisterView`

### Shared (`components/shared/`)
Cross-cutting utilities used across the app.

- `ErrorBoundary` — React error boundary that pushes errors to ErrorStore

## Dependency Rules

```
atoms ← molecules ← organisms ← templates ← App.tsx
                ↑
              pages (composes templates + organisms + molecules)
```

- **Atoms** import nothing from `components/`
- **Molecules** import only from `atoms/`
- **Organisms** import from `atoms/` and `molecules/`
- **Templates** import from `atoms/`, `molecules/`, and `organisms/`
- **Pages** import from `templates/`, `organisms/`, `molecules/`, `api/`, `hooks/`, `types/`
- **App.tsx** imports from `pages/`, `organisms/`, `molecules/`, `shared/`, `hooks/`

**Never** break this chain. Pages may import from `api/`, `hooks/`, and `types/` directly.

## Barrel Exports

Each subfolder has an `index.ts` for clean imports:

```tsx
import { Box, TextArea } from './components/atoms';
import { LoginForm, AuthExpiredModal } from './components/molecules';
import { SocialForm, SocialList, OwedSummary } from './components/organisms';
import { DebtSummary, SelfRegisterView } from './components/templates';
import { ErrorBoundary } from './components/shared';
import { LoginPage, DebtPage, SelfRegisterPage } from './pages';
```

**No top-level `components/index.ts` barrel** — always import from the specific subfolder.

## Guidelines

1. **Atoms & Molecules are pure**: Pass data and callbacks via props only. No API calls, no global stores.
2. **Templates are presentational**: Accept slot props (header, sidebar, children) or data/callback props. Zero business logic.
3. **Pages handle data fetching**: Use hooks, call APIs, manage state. Compose templates/molecules with data.
4. **Features → Organisms**: When the app grows, add a `features/` folder for domain-specific components. Keep generic UI in `atoms/` through `organisms/`, and move domain-specific components to `features/`.
5. **One import direction**: Follow the dependency chain above. Never import upward.
