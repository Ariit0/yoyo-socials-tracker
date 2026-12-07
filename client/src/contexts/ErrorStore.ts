import React, { useState, useEffect, useCallback } from 'react';

// ---------------------------------------------------------------------------
// Module-level error store — shared between ErrorBoundary (class component)
// and functional components like DashboardView.
// ---------------------------------------------------------------------------
type Listener = () => void;
let listeners = new Set<Listener>();
let currentError: string | null = null;

export function setError(message: string | null) {
  currentError = message;
  listeners.forEach(fn => fn());
}

export function clearError() {
  setError(null);
}

export function useErrorBanner() {
  const [error, setErrorLocal] = useState<string | null>(currentError);

  useEffect(() => {
    const fn: Listener = () => setErrorLocal(currentError);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);

  const dismiss = useCallback(() => {
    currentError = null;
    listeners.forEach(fn => fn());
  }, []);

  return { error, dismiss };
}
