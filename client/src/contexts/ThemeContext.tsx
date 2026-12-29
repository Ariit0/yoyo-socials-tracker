import React, { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState } from 'react';
import { defaultTheme, findTheme, Theme, themeCssVars, THEMES, themeSwatches } from '../styles/themes';

// ---------------------------------------------------------------------------
// Theme — one theme at a time on <html>, as --color-* CSS variables.
//
// Components need nothing from here to be themed: they colour through
// var(--color-*), so swapping the variables restyles everything without a
// re-render. The context is for choosing a theme, not for reading colours.
//
// The applied theme is a page's own (usePageTheme, e.g. the player-facing
// register page keeps Yoyo branding) or else the organiser's choice, which is
// remembered on this device.
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'theme';

function loadThemeId(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? defaultTheme.id;
  } catch {
    return defaultTheme.id; // storage blocked (e.g. some private modes)
  }
}

function saveThemeId(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // The choice still applies for this visit.
  }
}

interface ThemeContextValue {
  /** The organiser's chosen theme (not a page's own). */
  theme: Theme;
  themes: readonly Theme[];
  setTheme: (id: string) => void;
  setPageTheme: (theme: Theme | null) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function useThemeContext(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('Theme hooks must be used within ThemeProvider');
  return ctx;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [chosenId, setChosenId] = useState(loadThemeId);
  const [pageTheme, setPageTheme] = useState<Theme | null>(null);
  const chosen = findTheme(chosenId);
  const applied = pageTheme ?? chosen;

  // Layout effect: the variables are in place before the browser paints, so no flash of the
  // default colours.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const vars = themeCssVars(applied);
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    root.dataset.theme = applied.id;
    // The phone's status bar matches the page background in the installed app.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeSwatches(applied)[0]);
    return () => {
      for (const name of Object.keys(vars)) root.style.removeProperty(name);
      delete root.dataset.theme;
    };
  }, [applied]);

  const setTheme = useCallback((id: string) => {
    setChosenId(id);
    saveThemeId(id);
  }, []);

  const value = useMemo(
    () => ({ theme: chosen, themes: THEMES, setTheme, setPageTheme }),
    [chosen, setTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

/** The organiser's chosen theme, the themes on offer, and a setter (remembered on this device). */
export function useTheme(): Pick<ThemeContextValue, 'theme' | 'themes' | 'setTheme'> {
  const { theme, themes, setTheme } = useThemeContext();
  return { theme, themes, setTheme };
}

/**
 * Use this theme while the calling page is mounted, whatever the organiser chose; their
 * choice comes back on unmount. Pass a module-level constant: a new object each render
 * would re-apply the theme every time.
 */
export function usePageTheme(theme: Theme): void {
  const { setPageTheme } = useThemeContext();
  useLayoutEffect(() => {
    setPageTheme(theme);
    return () => setPageTheme(null);
  }, [theme, setPageTheme]);
}
