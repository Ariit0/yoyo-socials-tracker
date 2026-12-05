import React, { Component, ErrorInfo, PropsWithChildren } from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<PropsWithChildren, ErrorBoundaryState> {
  constructor(props: PropsWithChildren) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          className="login-container"
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'system-ui, sans-serif',
            padding: '1rem',
          }}
        >
          <div
            className="card"
            style={{ maxWidth: '480px', padding: '2rem' }}
          >
            <h2 style={{ marginTop: 0 }}>Something went wrong</h2>
            <p style={{ color: '#6b7280', margin: '0.5rem 0 1rem' }}>
              An unexpected error occurred while rendering the application.
            </p>
            {import.meta.env.DEV && this.state.error && (
              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: '6px',
                  padding: '0.75rem',
                  marginBottom: '1rem',
                  fontSize: '0.85rem',
                  color: '#991b1b',
                  overflow: 'auto',
                }}
              >
                <strong>Error:</strong> {this.state.error.message}
              </div>
            )}
            <button
              type="button"
              className="primary"
              onClick={() => {
                localStorage.clear();
                window.location.reload();
              }}
            >
              Clear cache &amp; reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
