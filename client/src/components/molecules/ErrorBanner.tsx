import React from 'react';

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
      <span className="error-banner-snackbar__message">{message}</span>
      <button
        type="button"
        className="error-banner-snackbar__close"
        onClick={onClose}
        aria-label="Dismiss"
      >
        ✕
      </button>
    </div>
  );
};

export default ErrorBanner;
