import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { useCallback, useEffect, useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useMatch,
  useLocation,
  useNavigate,
  useNavigationType,
  useOutletContext,
  useParams,
} from 'react-router';
import { clearAuthExpired, getAuthToken, isAuthExpired, issueReturnLink, logout as apiLogout, setAuthToken } from './api';
import AuthExpiredModal from './components/molecules/AuthExpiredModal';
import Button from './components/atoms/Button';
import DebtPage from './pages/DebtPage';
import DrinkCatalogPage from './pages/DrinkCatalogPage';
import SocialDrinksPage from './pages/SocialDrinksPage';
import ErrorBanner from './components/molecules/ErrorBanner';
import VersionFooter from './components/molecules/VersionFooter';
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

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5 * 1000, refetchOnWindowFocus: false },
  },
});

type Dashboard = ReturnType<typeof useDashboard>;

/** The organiser layout's dashboard data and mutations, for its child routes. */
function useDashboardContext(): Dashboard {
  return useOutletContext<Dashboard>();
}

/** Scroll to the top on forward navigation; back/forward keeps the browser's scroll position. */
const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  useEffect(() => {
    if (navigationType !== 'POP') window.scrollTo(0, 0);
  }, [pathname, navigationType]);
  return null;
};

// ---------------------------------------------------------------------------
// OrganiserLayout — header, nav and dashboard data for every signed-in route
// ---------------------------------------------------------------------------
const OrganiserLayout: React.FC<{
  onLogout: () => void;
  onLogin: (token: string) => void;
  authExpired: boolean;
}> = ({ onLogout, onLogin, authExpired }) => {
  const navigate = useNavigate();
  const dashboard = useDashboard();
  const { error, dismiss } = useErrorBanner();
  const onDashboard = useMatch('/');
  const onDebt = useMatch('/debt');
  const onDrinks = useMatch({ path: '/drinks', end: false });

  // Clear a stale token: the browser can keep one the server no longer accepts.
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

  const navLink = (active: boolean, label: string, path: string) => (
    <Button variant={active ? 'primary' : 'secondary'} onClick={() => navigate(path)}>
      {label}
    </Button>
  );

  return (
    <>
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
              {navLink(Boolean(onDashboard), 'Dashboard', '/')}
              {navLink(Boolean(onDebt), 'Debts', '/debt')}
              {navLink(Boolean(onDrinks), 'Drinks', '/drinks')}
              <Button variant="secondary" onClick={onLogout}>
                Logout
              </Button>
            </nav>
          </div>
        </header>

        <Outlet context={dashboard} />
      </div>
      {authExpired && <AuthExpiredModal onLogin={onLogin} />}
      <ErrorBanner message={error} onClose={dismiss} />
    </>
  );
};

// ---------------------------------------------------------------------------
// Route elements — adapt router state (params, navigate) to page props
// ---------------------------------------------------------------------------
const DashboardRoute: React.FC = () => {
  const dashboard = useDashboardContext();
  const navigate = useNavigate();
  return (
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
            onManageDrinks={(id) => navigate(`/drinks/${encodeURIComponent(id)}`)}
            onIssueReturnLink={async (socialId, paymentId) => {
              const { path } = await issueReturnLink(socialId, paymentId);
              return `${window.location.origin}${path}`;
            }}
          />
        </div>
      </div>
    </>
  );
};

const DebtRoute: React.FC = () => {
  const dashboard = useDashboardContext();
  const navigate = useNavigate();
  return <DebtPage socials={dashboard.socials} onTogglePaid={dashboard.togglePaid} onBack={() => navigate('/')} />;
};

const DrinkCatalogRoute: React.FC = () => {
  const dashboard = useDashboardContext();
  const navigate = useNavigate();
  return <DrinkCatalogPage socials={dashboard.socials} onOpenSocial={(id) => navigate(`/drinks/${encodeURIComponent(id)}`)} />;
};

const SocialDrinksRoute: React.FC = () => {
  const dashboard = useDashboardContext();
  const navigate = useNavigate();
  const { socialId = '' } = useParams();
  return (
    <SocialDrinksPage
      socialId={socialId}
      allSocials={dashboard.socials}
      socialsLoading={dashboard.socialsQuery.isLoading}
      onNavigate={(path) => navigate(path)}
    />
  );
};

const RegisterRoute: React.FC = () => {
  const { socialId } = useParams();
  return <SelfRegisterPage socialId={socialId ?? null} />;
};

// ---------------------------------------------------------------------------
// App — routes and organiser auth state
// ---------------------------------------------------------------------------
const App: React.FC = () => {
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(getAuthToken()));
  const [authExpired, setAuthExpired] = useState(isAuthExpired());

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
      // Stay on the current page (e.g. re-login from the auth-expired modal on /drinks/:id).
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
    navigate('/');
  }, [navigate]);

  return (
    <>
      <ScrollToTop />
      <Routes>
        {/* Public: players register with the link; no organiser login. */}
        <Route path="/register/:socialId?" element={<RegisterRoute />} />

        {/* Organiser: the login page until signed in. */}
        <Route
          element={
            isAuthenticated ? (
              <OrganiserLayout onLogout={handleLogout} onLogin={handleLogin} authExpired={authExpired} />
            ) : (
              <LoginPage onLogin={handleLogin} />
            )
          }
        >
          <Route index element={<DashboardRoute />} />
          <Route path="debt" element={<DebtRoute />} />
          <Route path="drinks" element={<DrinkCatalogRoute />} />
          <Route path="drinks/:socialId" element={<SocialDrinksRoute />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </>
  );
};

const Root: React.FC = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
        <VersionFooter version={__APP_VERSION__} />
      </ToastProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

/** The routes without a router, for rendering under another router (e.g. MemoryRouter in checks). */
export { App };

export default Root;
