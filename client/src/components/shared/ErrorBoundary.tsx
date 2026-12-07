import React, { Component, ErrorInfo, PropsWithChildren } from 'react';
import { setError } from '../../contexts/ErrorStore';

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
    setError(error.message);
  }

  render(): React.ReactNode {
    return this.props.children;
  }
}

export default ErrorBoundary;
