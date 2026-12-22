import { color, type ColorKey } from './tokens';

/**
 * A theme overrides some colour tokens (styles/tokens.ts, mirrored as --color-* CSS variables).
 * Anything it leaves out keeps the default. Components theme for free as long as they colour
 * through var(--color-*) rather than hex values or the static `color` constants.
 *
 * Themes are plain data so they can later come from per-account branding.
 */
export interface Theme {
  id: string;
  name: string;
  colors: Partial<Record<ColorKey, string>>;
}

/** CSS variable for a token key: textSecondary -> --color-text-secondary. */
export function cssVarName(key: string): string {
  return `--color-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

/** The theme's overrides as CSS custom properties. */
export function themeCssVars(theme: Theme): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(theme.colors)) {
    if (value) vars[cssVarName(key)] = value;
  }
  return vars;
}

/** The app's own look: no overrides, so the :root values in styles.css apply. */
export const defaultTheme: Theme = {
  id: 'default',
  name: 'Default',
  colors: {},
};

/** Yoyo Tea Moments (yoyoteamoments.com), as used by ybc-socials: tan, cream and dark brown. */
export const yoyoTeaMoments: Theme = {
  id: 'yoyo-tea-moments',
  name: 'Yoyo Tea',
  colors: {
    success: '#4f6b2f',
    successHover: '#5d7d38',
    danger: '#a3321f',
    dangerHover: '#8a2a1a',
    warning: '#a0571c',
    warningHover: '#b8662a',
    info: '#4a2e1a',
    infoHover: '#2c1810',

    textPrimary: '#2c1810',
    textSecondary: '#7b4f2e',
    textDisabled: '#a67c5b',
    textSlate: '#7b4f2e',

    bgPrimary: '#f5d9c0',
    bgSurface: '#fdf4ec',
    bgHover: '#f4e4d4',
    bgDanger: '#f6e1d9',
    bgSuccess: '#eaecd9',
    bgInfo: '#f4e4d4',
    bgMuted: '#f9ece0',
    bgSlate: '#f9ece0',

    borderDefault: 'rgba(74, 46, 26, 0.24)',
    borderSecondary: 'rgba(74, 46, 26, 0.14)',
    borderSlate: 'rgba(74, 46, 26, 0.14)',
    borderDanger: 'rgba(163, 50, 31, 0.3)',
    borderSuccess: 'rgba(79, 107, 47, 0.35)',
    borderBlue: 'rgba(74, 46, 26, 0.24)',
    borderWarning: 'rgba(160, 87, 28, 0.3)',

    blue: '#4a2e1a',
    blueHover: '#2c1810',
    blueDark: '#2c1810',
    blueBg: '#f0dcc8',
    redDark: '#a3321f',
    redBg: '#f6e1d9',
    redAccent: '#a3321f',
    greenBg: '#eaecd9',
    amberBg: '#fbe9d6',
    calendar: '#4a2e1a',
  },
};

/** The themes an organiser can choose from, default first. */
export const THEMES: readonly Theme[] = [defaultTheme, yoyoTeaMoments];

/** The theme with this id, or the default for an unknown one (e.g. a removed theme still in storage). */
export function findTheme(id: string | null | undefined): Theme {
  return THEMES.find((t) => t.id === id) ?? defaultTheme;
}

/** A few of the theme's colours (page, surface, accent), for previewing it in the theme picker. */
export function themeSwatches(theme: Theme): string[] {
  return (['bgPrimary', 'bgSurface', 'blue'] as const).map((key) => theme.colors[key] ?? color[key]);
}
