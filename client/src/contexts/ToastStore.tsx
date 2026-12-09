import React, { useState, useEffect, useCallback, createContext, useContext } from 'react';

// ---------------------------------------------------------------------------
// Toast store — module-level state with listeners.
// Supports optional undo callbacks for destructive actions.
// ---------------------------------------------------------------------------

export interface ToastItem {
  id: string;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
  variant?: 'info' | 'success' | 'warning' | 'error';
}

type Listener = () => void;
let listeners = new Set<Listener>();
let currentToasts: ToastItem[] = [];

export function addToast(toast: Omit<ToastItem, 'id'>) {
  const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  currentToasts = [...currentToasts, { ...toast, id }];
  listeners.forEach(fn => fn());
  return id;
}

export function dismissToast(id: string) {
  currentToasts = currentToasts.filter(t => t.id !== id);
  listeners.forEach(fn => fn());
}

export function clearToasts() {
  currentToasts = [];
  listeners.forEach(fn => fn());
}

export function useToast() {
  const [toasts, setToasts] = useState<ToastItem[]>(currentToasts);

  useEffect(() => {
    const fn: Listener = () => setToasts([...currentToasts]);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);

  return { toasts, addToast, dismissToast, clearToasts };
}

// ---------------------------------------------------------------------------
// ToastProvider — renders all active toasts at the root.
// ---------------------------------------------------------------------------

const ToastContext = createContext<ReturnType<typeof useToast> | null>(null);

export function useToastContext() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToastContext must be used within ToastProvider');
  return ctx;
}

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { toasts, dismissToast } = useToast();

  return (
    <ToastContext.Provider value={useToast()}>
      {children}
      <div className="toast-container" aria-live="polite">
        {toasts.map((toast) => (
          <Toast
            key={toast.id}
            toast={toast}
            onDismiss={() => dismissToast(toast.id)}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
};

// ---------------------------------------------------------------------------
// Toast component — individual toast with optional undo button.
// ---------------------------------------------------------------------------

const AUTO_DISMISS_MS = 5000;

const Toast: React.FC<{
  toast: ToastItem;
  onDismiss: () => void;
}> = ({ toast, onDismiss }) => {
  useEffect(() => {
    const timer = setTimeout(onDismiss, AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  const variantClass = toast.variant ? `toast--${toast.variant}` : '';

  return (
    <div className={`toast ${variantClass}`}>
      <span className="toast__accent">
        <span className="material-symbols-outlined">
          {toast.variant === 'error' && 'error'}
          {toast.variant === 'success' && 'check_circle'}
          {toast.variant === 'warning' && 'warning'}
          {(toast.variant === 'info' || !toast.variant) && 'info'}
        </span>
      </span>
      <span className="toast__message">{toast.message}</span>
      <div className="toast__actions">
        {toast.onUndo && toast.undoLabel && (
          <button
            className="toast__undo"
            onClick={() => {
              toast.onUndo?.();
              onDismiss();
            }}
          >
            Undo
          </button>
        )}
        <button
          className="toast__close"
          onClick={onDismiss}
          aria-label="Dismiss"
        >
          <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
            close
          </span>
        </button>
      </div>
    </div>
  );
};

export default Toast;
