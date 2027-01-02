# Design Token Standards

## Overview

This app uses a **flat, semantic-first design token system**. Tokens are defined once in a TypeScript constant object and mirrored as CSS custom properties for stylesheet usage.

**Why this approach:**
- **Type-safe** — TS constant gives IDE autocomplete, compile-time safety, tree-shakeability
- **Cross-app portable** — single file, flat structure, easy to extract into a shared package
- **Zero build tooling** — CSS variables work in stylesheets without a TS compiler
- **Theme-ready** — runtime theme switching via React state + context (override `:root` vars)

## Token Architecture

```
tokens.ts (TS constant)  →  type-safe imports, inline styles, cross-app reuse
       ↓ mirrors
:root CSS variables      →  stylesheet usage, runtime theme switching
```

### File Locations

| File | Purpose |
|------|---------|
| `client/src/styles/tokens.ts` | Source of truth — TypeScript constant object |
| `client/src/styles.css` | `:root { --color-* }` — mirrors tokens for CSS usage |

### Token Structure

Tokens are organized in a flat `color` object with semantic grouping:

```ts
export const color = {
  // Semantic (state/meaning-based)
  success: '#15803d',
  successHover: '#16a34a',
  danger: '#b91c1c',
  dangerHover: '#991b1b',

  // Text
  textPrimary: '#1f2937',
  textSecondary: '#6b7280',

  // Background
  bgPrimary: '#f3f4f6',
  bgSurface: '#ffffff',

  // Border
  borderDefault: '#d1d5db',
  borderDanger: '#fecaca',

  // Accent
  blue: '#2563eb',
  purple: '#7c3aed',
} as const;
```

### Naming Convention

| Category | Prefix | Examples |
|----------|--------|----------|
| Semantic | none | `success`, `danger`, `warning`, `info` |
| Text | `text` | `textPrimary`, `textSecondary`, `textDisabled` |
| Background | `bg` | `bgPrimary`, `bgSurface`, `bgDanger` |
| Border | `border` | `borderDefault`, `borderDanger` |
| Accent | none | `blue`, `purple`, `orange` |
| Hover states | `{base}Hover` | `successHover`, `dangerHover` |

**Rules:**
- Use kebab-case for CSS variables: `--color-success-hover`
- Use camelCase for TS object keys: `successHover`
- Hover states always follow `{base}Hover` pattern
- Never add new primitive colors without adding the hover variant
- Group by category (semantic → text → background → border → accent)

## Usage

### In CSS Stylesheets

Use CSS custom properties (mirrored in `:root`):

```css
.btn--icon.is-success {
  color: var(--color-success);
}

.btn--icon.is-success:hover:not(:disabled) {
  background: var(--color-bg-success);
}
```

### In TypeScript/React (Inline Styles)

Import from `tokens.ts`:

```tsx
import { color } from '../../styles/tokens';

// Inline style
<div style={{ color: color.success, backgroundColor: color.bgSurface }}>

// Token type for autocomplete
import type { ColorValue } from '../../styles/tokens';
```

### Cross-App Sharing

The flat structure in `tokens.ts` makes it easy to extract:

```ts
// In another app (e.g., a shared UI library)
import { color } from '@yoyo/design-tokens';

// Works as-is — flat object, no nesting
const styles = {
  text: { color: color.textPrimary },
  bg: { backgroundColor: color.bgSurface },
};
```

## Themes

A theme (`client/src/styles/themes.ts`) is plain data: an `id`, a `name` and `colors`, a partial map of token keys to override. `THEMES` lists the ones on offer: `defaultTheme` (no overrides, so the `:root` values apply) and `yoyoTeaMoments`.

`ThemeProvider` (`client/src/contexts/ThemeContext.tsx`, wrapping the whole app) applies one theme at a time, as `--color-*` variables on `<html>` (plus `data-theme`), before paint. Anything not overridden keeps its default. Components don't read the theme to get colours: they use `var(--color-*)`, so switching themes restyles everything without re-rendering them.

- **`useTheme()`** returns `{ theme, themes, setTheme }`: the organiser's choice, made with the `ThemePicker` in the signed-in header (every role) and remembered on the device (`localStorage` key `theme`). An unknown id falls back to the default.
- **`usePageTheme(theme)`** makes a page use its own theme while it's mounted, whatever the organiser chose. The register page uses it so players always see `yoyoTeaMoments`. Pass a module-level constant, not a new object each render.
- To add a theme: define it in `themes.ts` and add it to `THEMES`; the picker lists it automatically.
- Per-account branding later: load a `Theme` for the account and pass it to `usePageTheme` (players) or make it the default choice (organisers).
- **Themes only reach colours set through `var(--color-*)`.** The `color` constants in `tokens.ts` are fixed default values, so a component that should follow a theme must use `'var(--color-text-secondary)'` and similar strings, not `color.textSecondary` or hex.

## Adding New Tokens

1. **Add to `tokens.ts`** — place in the correct category group
2. **Add hover variant** if the token will be used on interactive elements
3. **Mirror in `:root`** in `styles.css` — use `--color-{name}` with the same hex value
4. **Use consistently** — never introduce a new hex value when a token exists

### Example: Adding a new semantic token

```ts
// 1. tokens.ts
export const color = {
  // ... existing tokens
  // Semantic
  success: '#15803d',
  successHover: '#16a34a',
  newToken: '#abcdef',       // ← add new
  newTokenHover: '#aabbcc',  // ← add hover
  // ...
};
```

```css
/* 2. styles.css :root */
:root {
  /* ... existing */
  --color-new-token: #abcdef;
  --color-new-token-hover: #aabbcc;
}
```

## Migration Rule

**Never hardcode colors in components or stylesheets.** If you need a color:
1. Check if a token already exists in `tokens.ts`
2. If yes, use it (via CSS variable or TS import)
3. If no, add it to `tokens.ts` first, then use it

Existing hardcoded colors should be migrated gradually during feature work.
