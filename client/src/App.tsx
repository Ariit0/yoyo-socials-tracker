import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { useCallback, useEffect, useState } from 'react';
import { clearAuthExpired, getAuthToken, isAuthExpired, issueReturnLink, logout as apiLogout, setAuthToken } from './api';
import { Payment, SocialSummary } from './types';
import AuthExpiredModal from './components/molecules/AuthExpiredModal';
import Button from './components/atoms/Button';
import DebtPage from './pages/DebtPage';
import DrinkCatalogPage from './pages/DrinkCatalogPage';
import SocialDrinksPanel from './pages/SocialDrinksPanel';
import ErrorBanner from './components/molecules/ErrorBanner';
import ErrorBoundary from './components/shared/ErrorBoundary';
import LoginPage from './pages/LoginPage';
import OwedSummary from './components/organisms/OwedSummary';
import SelfRegisterPage from './pages/SelfRegisterPage';
import SocialForm from './components/organisms/SocialForm';
import SocialList from './components/organisms/SocialList';
import Typography from './components/atoms/Typography';
import { useDashboard } from './hooks/useSocials';
import { setError, useErrorBanner } from './contexts/ErrorStore';
import { ToastProvider } from './contexts/ToastStore';

type Route = 'dashboard' | 'debt' | 'drinks' | 'register' | 'login';

function parseRegisterRoute(pathname: string): { isRegisterRoute: boolean; socialId: string | null } {
  if (pathname === '/register' || pathname === '/register/') {
    return { isRegisterRoute: true, socialId: null };
  }
  const match = pathname.match(/^\/register\/([^/]+)\/?$/);
  if (match) {
    return { isRegisterRoute: true, socialId: decodeURIComponent(match[1]) };
  }
  return { isRegisterRoute: false, socialId: null };
}

function parseRoute(pathname: string): Route {
  if (pathname === '/debt' || pathname === '/debt/') return 'debt';
  if (pathname === '/drinks' || pathname === '/drinks/') return 'drinks';
  const { isRegisterRoute } = parseRegisterRoute(pathname);
  if (isRegisterRoute) return 'register';
  return 'dashboard';
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5 * 1000, refetchOnWindowFocus: false },
  },
});

// ---------------------------------------------------------------------------
// DashboardView — only rendered when authenticated; owns useDashboard() hook
// ---------------------------------------------------------------------------
const DashboardView: React.FC<{
  currentRoute: Route;
  onLogout: () => void;
  onNavigate: (route: Route, path: string) => void;
}> = ({ currentRoute, onLogout, onNavigate }) => {
  const dashboard = useDashboard();

  // Clear stale token on mount — if the server was restarted, in-memory tokens
  // are wiped but the browser still has the old token, causing 401 errors.
  useEffect(() => {
    if (!dashboard.socialsQuery.isError) return;
    const err = dashboard.socialsQuery.error;
    const isAuthError =
      err instanceof Error &&
      (err.message.includes('401') ||
        err.message.toLowerCase().includes('unauthori') ||
        err.message.toLowerCase().includes('invalid token'));
    if (!isAuthError) return;

    console.warn('Stale token detected — clearing and redirecting to login');
    setAuthToken(null);
    onLogout();
    window.history.pushState({}, '', '/');
  }, [dashboard.socialsQuery.isError, dashboard.socialsQuery.error, onLogout]);

  // Push mutation/query errors into the shared error store.
  useEffect(() => {
    if (dashboard.socialsQuery.isError) {
      setError(dashboard.socialsQuery.error instanceof Error ? dashboard.socialsQuery.error.message : 'Failed to load socials');
    } else if (dashboard.togglePaidMutation.isError) {
      setError(dashboard.togglePaidMutation.error instanceof Error ? dashboard.togglePaidMutation.error.message : 'Failed to update payment');
    } else if (dashboard.deletePaymentMutation.isError) {
      setError(dashboard.deletePaymentMutation.error instanceof Error ? dashboard.deletePaymentMutation.error.message : 'Failed to delete payment');
    } else if (dashboard.deleteSocialMutation.isError) {
      setError(dashboard.deleteSocialMutation.error instanceof Error ? dashboard.deleteSocialMutation.error.message : 'Failed to delete social');
    } else if (dashboard.createSocialMutation.isError) {
      setError(dashboard.createSocialMutation.error instanceof Error ? dashboard.createSocialMutation.error.message : 'Failed to create social');
    }
  }, [
    dashboard.socialsQuery.isError, dashboard.socialsQuery.error,
    dashboard.togglePaidMutation.isError, dashboard.togglePaidMutation.error,
    dashboard.deletePaymentMutation.isError, dashboard.deletePaymentMutation.error,
    dashboard.deleteSocialMutation.isError, dashboard.deleteSocialMutation.error,
    dashboard.createSocialMutation.isError, dashboard.createSocialMutation.error,
  ]);

  const navLink = (route: Route, label: string, path: string) => (
    <Button
      variant={currentRoute === route ? 'primary' : 'secondary'}
      onClick={() => onNavigate(route, path)}
    >
      {label}
    </Button>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <Typography variant="h1">Badminton Social Tracker</Typography>
            <p className="app-subtitle">
              Track who owes you for sessions, split costs by formula, or set a fixed price to see
              potential profit.
            </p>
          </div>
          <nav className="app-nav">
            {navLink('dashboard', 'Dashboard', '/')}
            {navLink('debt', 'Debts', '/debt')}
            {navLink('drinks', 'Drinks', '/drinks')}
            <Button variant="secondary" onClick={onLogout}>
              Logout
            </Button>
          </nav>
        </div>
      </header>

      {currentRoute === 'drinks' ? (
        <DrinkCatalogPage />
      ) : currentRoute === 'debt' ? (
        <DebtPage
          socials={dashboard.socials}
          onTogglePaid={dashboard.togglePaid}
          onBack={() => {
            window.history.pushState({}, '', '/');
            window.dispatchEvent(new PopStateEvent('popstate'));
          }}
        />
      ) : (
        <>
          <OwedSummary socials={dashboard.socials} onTogglePaid={dashboard.togglePaid} />

          <div className="main-grid">
            <SocialForm onCreateSocial={dashboard.createSocial} />
            <div>
              <SocialList
                socials={dashboard.socials}
                onTogglePaid={dashboard.togglePaid}
                onDeletePayment={dashboard.deletePayment}
                onDeleteSocial={dashboard.deleteSocial}
                onAddAttendee={dashboard.addAttendee}
                onUpdateSocial={dashboard.updateSocial}
                onToggleAttendance={dashboard.toggleAttendance}
                renderDetailExtras={(social) => (
                  <SocialDrinksPanel social={social} allSocials={dashboard.socials} />
                )}
                onIssueReturnLink={async (socialId, paymentId) => {
                  const { path } = await issueReturnLink(socialId, paymentId);
                  return `${window.location.origin}${path}`;
                }}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// App — top-level component; no hooks called unconditionally
// ---------------------------------------------------------------------------
const App: React.FC = () => {
  const [currentRoute, setCurrentRoute] = useState<Route>(parseRoute(window.location.pathname));
  const { socialId } = parseRegisterRoute(window.location.pathname);
  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(getAuthToken()));
  const [authExpired, setAuthExpired] = useState(isAuthExpired());
  const { error, dismiss } = useErrorBanner();

  useEffect(() => {
    const onPopState = () => {
      setCurrentRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Watch for auth-expired flag set by the API client
  useEffect(() => {
    const interval = setInterval(() => {
      if (isAuthExpired() && !authExpired) {
        setAuthExpired(true);
      }
    }, 500);
    return () => clearInterval(interval);
  }, [authExpired]);

  const handleLogin = useCallback(
    (token: string) => {
      setAuthToken(token);
      clearAuthExpired();
      setAuthExpired(false);
      setIsAuthenticated(true);
      setCurrentRoute('dashboard');
      window.history.pushState({}, '', '/');
      // Refetch all queries with the fresh token so the UI shows up-to-date data.
      void queryClient.invalidateQueries();
    },
    []
  );

  const handleLogout = useCallback(async () => {
    try {
      await apiLogout();
    } catch {
      // Ignore logout errors (token may be expired or body parser rejects empty body)
    }
    setAuthToken(null);
    setIsAuthenticated(false);
    setCurrentRoute('login');
    window.history.pushState({}, '', '/');
  }, []);

  const navigate = useCallback((route: Route, path: string) => {
    window.history.pushState({}, '', path);
    setCurrentRoute(route);
  }, []);

  if (currentRoute === 'register') {
    return <SelfRegisterPage socialId={socialId} />;
  }

  if (!isAuthenticated) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return (
    <>
      <DashboardView
        currentRoute={currentRoute}
        onLogout={handleLogout}
        onNavigate={navigate}
      />
      {authExpired && <AuthExpiredModal onLogin={handleLogin} />}
      <ErrorBanner message={error} onClose={dismiss} />
    </>
  );
};

const Root: React.FC = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <App />
      </ToastProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default Root;
