import { useEffect } from 'react';

/**
 * Offer to install the app (add it to the home screen) while `enabled`, by linking the web
 * manifest. Only organiser pages do: the app opens at `/`, which is no use to a player, whose
 * link changes with every social.
 */
export function useInstallable(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = '/manifest.json';
    document.head.append(link);
    return () => link.remove();
  }, [enabled]);
}
