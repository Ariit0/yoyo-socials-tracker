import { useEffect } from 'react';
import { Theme, themeCssVars } from '../styles/themes';

/**
 * Apply a theme to the whole document (page background included) while the calling page is
 * mounted; the defaults come back on unmount. Pass null for the default theme.
 */
export function useTheme(theme: Theme | null): void {
  useEffect(() => {
    if (!theme) return;
    const root = document.documentElement;
    const vars = themeCssVars(theme);
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    root.dataset.theme = theme.id;
    return () => {
      for (const name of Object.keys(vars)) root.style.removeProperty(name);
      delete root.dataset.theme;
    };
  }, [theme]);
}
