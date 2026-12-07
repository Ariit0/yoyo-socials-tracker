import React from 'react';
import Button from '../atoms/Button';
import Typography from '../atoms/Typography';

interface ErrorBannerProps {
  message: string | null;
  onClose: () => void;
}

const ErrorBanner: React.FC<ErrorBannerProps> = ({ message, onClose }) => {
  if (!message) return null;

  return (
    <div
      className="error-banner-snackbar"
      role="alert"
    >
      <Typography>{message}</Typography>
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
