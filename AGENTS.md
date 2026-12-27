# AGENTS.md — Yoyo Badminton Social Tracker

## Project overview

Full-stack app for tracking badminton social costs, splitting expenses, and managing attendee payments.

| Layer | Tech |
|-------|------|
| Frontend | React 19 + TypeScript + Vite, S3 + CloudFront |
| Backend | Node.js + TypeScript + Fastify, Lambda + API Gateway V2 |
| Storage | S3 (prod) / JSON files (local dev) |
| Infra | Terraform |

**URLs:** `socials.ariito.com` (frontend) · `api.ariito.com` (API)

## Finding code

When a request names a feature ("social session", "prep queue", "return link"), look it up in `docs/FEATURE_MAP.md` before searching the codebase: it maps features to their frontend and backend files. Update it in the same change when you add, move, rename or remove a feature or a file it lists.

## Quick commands

All commands assume Node **v26.14.0** via nvm (`~/.nvm/versions/node/v26.14.0/bin/node`).

```bash
# Type-check both sides (zero errors expected)
export PATH="/home/ariito/.nvm/versions/node/v26.14.0/bin:$PATH"
cd client && npx tsc --noEmit
cd ../server && npx tsc --noEmit

# Local dev (two terminals)
cd server && npm run dev          # → http://localhost:4000
cd client && npm run dev          # → http://localhost:5173 (proxies /badminton/{auth,socials,payments,attendances,drinks} to :4000)

# Production builds
cd client && npm run build        # → client/dist/
cd server && npm run build        # → server/dist/

# Deploy
./deploy.sh all                   # infra + backend + frontend
./deploy.sh infra
./deploy.sh backend
./deploy.sh frontend
```

## Architecture

### Frontend — Atomic Design

```
atoms ← molecules ← organisms ← templates ← pages ← App.tsx
```

| Level | Location | Responsibility |
|-------|----------|----------------|
| Atoms | `components/atoms/` | Single-purpose dumb UI (Box, Button, Badge, Input, TextArea, Typography, Modal) |
| Molecules | `components/molecules/` | Small atom compositions with callbacks only (LoginForm, AuthExpiredModal, ErrorBanner) |
| Organisms | `components/organisms/` | Domain-aware UI combining atoms + molecules (SocialForm, SocialList, OwedSummary) |
| Templates | `components/templates/` | Presentational full-screen views, zero business logic (DebtSummary, SelfRegisterView) |
| Pages | `pages/` | Thin wrappers: data fetching, state, composing templates/organisms (LoginPage, DebtPage, SelfRegisterPage) |

**Dependency rules:**
- Atoms never import from `components/`
- Molecules only import from `atoms/`
- Organisms import from `atoms/` + `molecules/`
- Templates import from `atoms/` + `molecules/` + `organisms/`
- Pages may import from `templates/`, `organisms/`, `molecules/`, `api/`, `hooks/`, `types/`, `contexts/`, `utils/`
- **No top-level** `components/index.ts` barrel — always import from the specific subfolder
- Every subfolder has its own `index.ts` barrel

**All UI elements must use atoms** — no raw `<div>`, `<button>`, `<span>` etc. in molecules, organisms, or templates.

Deep docs: `docs/standards/FRONTEND_STANDARDS.md`, `docs/standards/DESIGN_TOKENS.md`, `docs/architecture/frontend-architecture.md`

### Backend — Fastify + JSON store

- Entry: `server/src/index.ts` (app factory)
- Storage: `server/src/store/` — dispatches to S3 (prod) or local JSON (dev)
- Routes: `server/src/routes/` — auth, socials, payments, attendance, drinks, ping
- Cost logic: `server/src/utils/costCalculator.ts` — pure functions (also `utils/drinkOrderStatus.ts`, `utils/currency.ts`, `utils/date.ts`)
- Types: `server/src/types.ts` (duplicated on client)

Deep docs: `docs/architecture/backend-architecture.md`, `docs/standards/BACKEND_STANDARDS.md`

### API

All routes prefixed with `/badminton/`. Full spec: `docs/api/openapi.yaml`

Auth: signed stateless bearer token carrying a role (24h, sliding via a refreshed `X-Auth-Token` response header). Roles: `admin` (everything, `requireAuth`) and an interim drinks-only login (`drinks`: organiser drinks routes only, `requireDrinksAccess`; 403 elsewhere). See `docs/architecture/security.md` → Roles. Public routes: `/socials/:id/public`, `/socials/:id/register`, `/socials/:id/registration`, `DELETE /socials/:socialId/payments/:paymentId` (self-unregister), `/drinks/public/*`. Public routes that act on a player need their return-link token in `X-Registration-Token`. Design: `docs/plan/registration-tokens.md`.

Drinks module (`/badminton/drinks`): catalog, per-social menus and orders. Design, statuses and currency rules: `docs/drinks-migration-plan.md`. UI: socials list with drink summaries at `/drinks`, catalog at `/drinks/catalog`, a drinks page per social at `/drinks/:socialId` (drink payments, prep, menu), player ordering and "Your costs" on the register page (`docs/architecture/frontend-architecture.md` → Drinks UI). Toppings are add-ons to a drink, never ordered alone.

### Storage Architecture

Full details: `docs/architecture/storage.md`

- **Dev**: JSON files in `data/` directory
- **Prod**: S3 JSON objects (`socials.json`, `payments/{socialId}.json`, `attendances.json`, `drinks/catalog.json`, `drinks/menus/{socialId}.json`, `drinks/orders/{socialId}.json`)
- **Soft deletes** (`deletedUTC`) are purged after 14 days by a scheduled Lambda run every 14 days (`store/purge.ts`, `terraform/purge.tf`); the default drink catalog is seeded with `npm run seed:drinks` / Lambda event `{ "task": "seed-drinks" }`
- **Legacy data** migrates on read (old root `{socialId}.json` payments, `paidAt` → `paidUTC`, drink orders without `toppings`); see the storage doc
- **Interface**: Abstract store (`server/src/store/index.ts`) — routes are backend-agnostic
- **Target**: DynamoDB (planned) — flat items, no nesting. Migration path documented in storage architecture doc.
- **Concurrency**: Optimistic locking via `Payment.version` field in `updateStore` (retry loop, up to 3 attempts)
- **Why not DynamoDB yet**: Cost is negligible (~$1-5/mo) but not worth the infra complexity for a personal app with one admin. Revisit when multi-account support is needed.

## Project-specific gotchas

### Never deploy without explicit permission

**Always ask the user before running any deployment command.** This includes `deploy.sh`, `terraform apply`, `terraform plan` (when it would trigger an apply), or any command that pushes changes to AWS. The user must explicitly say "deploy" or "go ahead" before any infrastructure or code changes reach production or staging.

### No type casts

Avoid `value as T` and **never** use `as any` — use route generics, annotations, type guards or `unknown` + narrowing instead (`as const` is fine). Full rule: `docs/standards/BACKEND_STANDARDS.md` → "No Type Casts". Remove legacy casts when touching surrounding code.

### App version

The footer shows `v` + `client/package.json` `version` (injected as `__APP_VERSION__` in `vite.config.ts`). Bump it when releasing, so a deploy can be verified by looking at the footer.

### Changelog

`CHANGELOG.md` (repo root, [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format) records what changed in each version:

- With every user-visible change (feature, fix, behaviour or deploy change), add a line under **Unreleased** in the right group (Added, Changed, Fixed, Removed, Security), written for the person using the app rather than as a commit message.
- When bumping the version, in the same commit: rename **Unreleased** to `[x.y.z] - YYYY-MM-DD`, add a fresh empty **Unreleased** above it, and update the compare links at the bottom.
- Pure refactors, docs and tooling changes don't need an entry.

### Node version

Always use Node **v26.14.0** (`~/.nvm/versions/node/v26.14.0/bin/node`). Newer versions will fail type-checks.

### AWS CLI hangs

The `ariito-sdk` profile hangs during credential chain resolution. Use the **AWS Console** for manual operations. Terraform runs in its own process and works fine.

### SuperDeveloper role permissions

The `SuperDeveloper` role is managed outside Terraform. When Terraform needs permissions that `SuperDeveloper` doesn't have (e.g., new S3/Lambda/CloudFront actions), update the policy file:

```
infrastructure/aws/superdevelopers-role-policy.json
```

Then paste the updated JSON into the **SuperDeveloper role's existing inline policy** via the AWS Console (IAM → Roles → SuperDeveloper → Permissions → edit the inline policy). Do **not** create separate `aws_iam_policy` resources in Terraform for SuperDeveloper permissions.

If entirely new policies are needed (not part of the SuperDeveloper role), create new JSON files under `infrastructure/aws/` and attach them manually via the AWS Console.

### Auth tokens are stateless

Lambda runs several instances at once and they share no memory, so auth must never depend on in-process state (an in-memory token `Map` used to 401 parallel requests). Tokens are HMAC-signed with a key derived from the admin credentials; any instance can verify them. Changing the admin password signs everyone out. The frontend detects a 401 and shows `AuthExpiredModal`.

New response headers the client must read need adding to both CORS configs (`expose_headers` in `apigateway.tf`, `exposedHeaders` in `server/src/index.ts`); new request headers need `allow_headers`.

### Date handling

Dates are stored as `YYYY-MM-DD` strings with **no timezone info**. Registration cutoff uses `<` (strictly less than) on **both** frontend and backend — same-day registration is allowed.

### Duplicate attendee names

Backend returns HTTP 409 on exact duplicate names (case-insensitive, trimmed). Frontend auto-suffixes with `(2)`, `(3)`, etc. and shows a snackbar notification. Both self-register and admin add-attendee flows use this pattern.

### Error routing

All network errors route to the snackbar via `ErrorStore` (`contexts/ErrorStore.ts`). Atoms, molecules, and templates **never** call `setError` directly — only pages do. Templates must never call API functions.

### Auth modal is non-dismissable

No close button, no overlay click-to-close. Scales to content with `max-height: 90vh` and `align-self: center`.

### Barrel exports

Every `components/` subfolder has its own `index.ts`. **No** top-level `components/index.ts`. Always import from the subfolder, e.g.:

```ts
import { Box, Badge } from './components/atoms';
import { LoginForm } from './components/molecules';
```

### React Query usage

State lives in React Query (`hooks/useSocials.ts`). All mutations use optimistic updates with rollback on error. The query key is `SOCIALS_QUERY_KEY` (`['socials']`). Pages consume `useDashboard()` which returns `socials` + all mutation helpers.

### Data files

Local dev stores data as JSON files in the project-root `data/` directory, with the same layout as S3 (`socials.json`, `attendances.json`, `payments/{socialId}.json`, `drinks/…`). Prod uses S3 bucket `yoyo-social-data-dev` (or `...-prod`).

### Vite proxy

Dev server on port 5173 proxies `/badminton/auth`, `/badminton/socials`, `/badminton/payments`, `/badminton/attendances` and `/badminton/drinks` to `localhost:4000`. The client calls the full `/badminton/...` paths.

**When adding new backend routes:** Always add a matching proxy entry in `client/vite.config.ts`. Without it, requests from the dev frontend won't reach the local server and will return 404.

```ts
// client/vite.config.ts — add every new /badminton/* route here
proxy: {
  '/badminton/auth': 'http://localhost:4000',
  '/badminton/socials': 'http://localhost:4000',
  '/badminton/payments': 'http://localhost:4000',
  '/badminton/attendances': 'http://localhost:4000',
  '/badminton/drinks': 'http://localhost:4000',
},
```

## Deployment

### Commit hygiene

Before committing, always review the diff and consider whether changes can be split into smaller, logical commits. A good rule of thumb: each commit should represent a single coherent change (e.g. "add field to type", "update backend handler", "update frontend API call") rather than a catch-all "implement feature".

**Conventional Commits:** Use the `type: description` format for commit messages. Types:

| Type | When to use |
|------|-------------|
| `feat` | A new feature |
| `fix` | A bug fix |
| `docs` | Documentation-only changes |
| `refactor` | Code change that neither fixes a bug nor adds a feature |
| `style` | Formatting, missing semicolons, etc. (no code change) |
| `test` | Adding or correcting tests |
| `chore` | Build process, auxiliary tools, dependency updates |

Examples:
```
feat: switch soft-delete to PATCH with deletedUTC field
fix: undo toast not restoring deleted social
docs: add soft-delete convention to backend standards
refactor: optimistically remove from cache on delete
```

**Generated files:** Never commit generated/build artifacts. `infrastructure/terraform/lambda.zip` is already in `.gitignore` — if it gets tracked, remove it with `git rm --cached`.

```bash
# Review what will be committed
git diff --stat
git diff

# Stage selectively if changes can be split
git add <file1> <file2>
git commit -m "feat: commit 1"
git add <file3> <file4>
git commit -m "docs: commit 2"

# Remove accidentally tracked generated files
git rm --cached infrastructure/terraform/lambda.zip
git commit --amend --no-edit
```

One-command deploy via `deploy.sh` (reads `ENVIRONMENT` env var, default `dev`).

```bash
./deploy.sh all                   # infra + backend + frontend
./deploy.sh infra
./deploy.sh backend
./deploy.sh frontend
./deploy.sh cleanup               # delete old frontend files the live build no longer uses (asks first)
```

### Zero-downtime frontend deployment

Frontend deploys **without `--delete`** so old files stay in S3 during the CloudFront invalidation window. Vite cache-busts all asset filenames (`index-abc123.js`), so only `index.html` needs invalidation:

1. `aws s3 sync` of `assets/` with `Cache-Control: public, max-age=31536000, immutable` (hashed names, safe to cache forever), then `index.html` and any other root files with `Cache-Control: no-cache` — no deletion
2. `cloudfront create-invalidation --paths /index.html` — refreshes HTML at the edge
3. Browsers revalidate `index.html` on every load, so the next visit gets the new build — no hard refresh needed (this matters on mobile, where a hard refresh is awkward)

Keep these headers if the upload changes: without `Cache-Control`, browsers guess how long to keep `index.html` and can serve a stale app for hours.

Old assets stay in S3 until `./deploy.sh cleanup` removes them. Run it a while after a deploy (a day is safe, so tabs left open on the old build, which may still load its lazy chunks, have moved on). It refuses to run unless `client/dist` matches the live `index.html`, and only deletes files that are not in `client/dist`.

**No lifecycle expiration on the frontend bucket.** S3 expiration counts from upload time, not from when a file stops being used, so a 7-day rule deleted the whole live site after a week without deploys.

Infra lives in `infrastructure/terraform/`. Terraform state is local.

Deep docs: `docs/deployment/deployment-guide.md`, `infrastructure/terraform/README.md`

## Security

Deep docs: `docs/architecture/security.md`, `docs/aws-security.md`

Key points:
- Organiser auth: username/password → bearer token (24h sliding window, `requireAuth` preHandler)
- Public registration: URL obscurity (social ID in URL); acting on a registration (unregister, +1s, drink orders) needs the player's private return link `/register/{id}#t=token`
- No rate limiting on login endpoint
- CORS allows all origins (`origin: true`) — restrict in production
- `registrationTokenHash` is server-only: a `preSerialization` hook strips it from every response — never add it to client types
- Money: integer minor units (`…Minor` fields) + the social's ISO 4217 `currency` everywhere; UI is AUD-only for now (no currency picker). Money fields in requests must be non-negative integers (400 otherwise)
