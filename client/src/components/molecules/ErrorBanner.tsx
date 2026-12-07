import React, { useEffect } from 'react';
import Button from '../atoms/Button';
import Typography from '../atoms/Typography';

interface ErrorBannerProps {
  message: string | null;
  onClose: () => void;
}

const AUTO_DISMISS_MS = 4000;

const ErrorBanner: React.FC<ErrorBannerProps> = ({ message, onClose }) => {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClose, AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [message, onClose]);

  if (!message) return null;

  return (
    <div
      className="error-banner-snackbar"
      role="alert"
    >
      <span className="error-banner-snackbar__accent">
        <span className="material-symbols-outlined">error</span>
      </span>
      <Typography className="error-banner-snackbar__message">{message}</Typography>
      <Button
        variant="icon"
        type="button"
        className="error-banner-snackbar__close"
        onClick={onClose}
        aria-label="Dismiss"
        title="Dismiss"
      >
        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
          close
        </span>
      </Button>
    </div>
  );
};

export default ErrorBanner;
