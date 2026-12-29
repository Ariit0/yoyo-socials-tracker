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
import { clearAuthExpired, getAuthRole, isAuthExpired, issueReturnLink, logout as apiLogout, setAuthToken } from './api';
import { AuthRole } from './types';
import AuthExpiredModal from './components/molecules/AuthExpiredModal';
import Button from './components/atoms/Button';
import ShuttleMascot from './components/atoms/ShuttleMascot';
import DebtPage from './pages/DebtPage';
import DrinkCatalogPage from './pages/DrinkCatalogPage';
import DrinkSocialsPage from './pages/DrinkSocialsPage';
import { DrinksSection } from './components/molecules/DrinksSectionTabs';
import SocialDrinksPage from './pages/SocialDrinksPage';
import ErrorBanner from './components/molecules/ErrorBanner';
import ThemePicker from './components/molecules/ThemePicker';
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
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { themeSwatches } from './styles/themes';
import { loadLastSession } from './utils/installedApp';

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

interface SignedInProps {
  onLogout: () => void;
  onLogin: (token: string) => void;
  authExpired: boolean;
}

/** Header (title, nav, extra controls, Logout), page content, auth-expired modal and error banner. */
const SignedInShell: React.FC<SignedInProps & {
  subtitle: string;
  nav: Array<{ label: string; path: string; active: boolean }>;
  /** Shown in the nav before Logout (e.g. the admin's theme picker). */
  headerControls?: React.ReactNode;
  children: React.ReactNode;
}> = ({ onLogout, onLogin, authExpired, subtitle, nav, headerControls, children }) => {
  const navigate = useNavigate();
  const { error, dismiss } = useErrorBanner();
  return (
    <>
      <div className="app-container">
        <header className="app-header">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
            <div>
              <div className="app-brand">
                <ShuttleMascot size={56} motion="idle" />
                <Typography variant="h1">Badminton Social Tracker</Typography>
              </div>
              <p className="app-subtitle">{subtitle}</p>
            </div>
            <nav className="app-nav">
              {nav.map((item) => (
                <Button key={item.path} variant={item.active ? 'primary' : 'secondary'} onClick={() => navigate(item.path)}>
                  {item.label}
                </Button>
              ))}
              {headerControls}
              <Button variant="secondary" onClick={onLogout}>
                Logout
              </Button>
            </nav>
          </div>
        </header>

        {children}
      </div>
      {authExpired && <AuthExpiredModal onLogin={onLogin} />}
      <ErrorBanner message={error} onClose={dismiss} />
    </>
  );
};

// ---------------------------------------------------------------------------
// DrinksLayout — the drinks-only login: Drinks pages only, no dashboard data
// ---------------------------------------------------------------------------
const DrinksLayout: React.FC<SignedInProps> = (props) => (
  <SignedInShell
    {...props}
    subtitle="Manage the drinks catalog, each social's menu, drink payments and the prep queue."
    nav={[{ label: 'Drinks', path: '/drinks', active: true }]}
  >
    <Outlet />
  </SignedInShell>
);

// ---------------------------------------------------------------------------
// OrganiserLayout — the admin login: header, nav and dashboard data
// ---------------------------------------------------------------------------
const OrganiserLayout: React.FC<SignedInProps> = ({ onLogout, onLogin, authExpired }) => {
  const dashboard = useDashboard();
  const { theme, themes, setTheme } = useTheme();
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
    } else if (dashboard.toggleAttendanceMutation.isError) {
      setError(dashboard.toggleAttendanceMutation.error instanceof Error ? dashboard.toggleAttendanceMutation.error.message : 'Failed to update attendance');
    }
  }, [
    dashboard.socialsQuery.isError, dashboard.socialsQuery.error,
    dashboard.togglePaidMutation.isError, dashboard.togglePaidMutation.error,
    dashboard.deletePaymentMutation.isError, dashboard.deletePaymentMutation.error,
    dashboard.deleteSocialMutation.isError, dashboard.deleteSocialMutation.error,
    dashboard.createSocialMutation.isError, dashboard.createSocialMutation.error,
    dashboard.toggleAttendanceMutation.isError, dashboard.toggleAttendanceMutation.error,
  ]);

  return (
    <SignedInShell
      onLogout={onLogout}
      onLogin={onLogin}
      authExpired={authExpired}
      subtitle="Track who owes you for sessions, split costs by formula, or set a fixed price to see potential profit."
      nav={[
        { label: 'Dashboard', path: '/', active: Boolean(onDashboard) },
        { label: 'Debts', path: '/debt', active: Boolean(onDebt) },
        { label: 'Drinks', path: '/drinks', active: Boolean(onDrinks) },
      ]}
      headerControls={
        <ThemePicker
          themes={themes.map((t) => ({ id: t.id, name: t.name, swatches: themeSwatches(t) }))}
          value={theme.id}
          onChange={setTheme}
        />
      }
    >
      <Outlet context={dashboard} />
    </SignedInShell>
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

// Drinks routes don't use the dashboard context: they also serve the drinks-only login.
function drinksSectionPath(section: DrinksSection): string {
  return section === 'catalog' ? '/drinks/catalog' : '/drinks';
}

const DrinkSocialsRoute: React.FC = () => {
  const navigate = useNavigate();
  return (
    <DrinkSocialsPage
      onOpenSocial={(id) => navigate(`/drinks/${encodeURIComponent(id)}`)}
      onSectionChange={(section) => navigate(drinksSectionPath(section))}
    />
  );
};

const DrinkCatalogRoute: React.FC = () => {
  const navigate = useNavigate();
  return <DrinkCatalogPage onSectionChange={(section) => navigate(drinksSectionPath(section))} />;
};

const SocialDrinksRoute: React.FC = () => {
  const navigate = useNavigate();
  const { socialId = '' } = useParams();
  return <SocialDrinksPage socialId={socialId} onNavigate={(path) => navigate(path)} />;
};

const RegisterRoute: React.FC = () => {
  const { socialId } = useParams();
  const navigate = useNavigate();
  return <SelfRegisterPage socialId={socialId ?? null} onOpenAnother={() => navigate('/')} />;
};

/** Where the installed app launches: the player's last session, or `/` for organisers. */
const StartRoute: React.FC<{ signedIn: boolean }> = ({ signedIn }) => {
  const lastSession = signedIn ? null : loadLastSession();
  return <Navigate to={lastSession ? `/register/${lastSession}` : '/'} replace />;
};

// ---------------------------------------------------------------------------
// App — routes and organiser auth state
// ---------------------------------------------------------------------------
const App: React.FC = () => {
  const navigate = useNavigate();
  // Signed-in role (from the token); null = signed out, or a token from before roles existed.
  const [role, setRole] = useState<AuthRole | null>(() => getAuthRole());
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
      setRole(getAuthRole(token));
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
    setRole(null);
    navigate('/');
  }, [navigate]);

  return (
    <>
      <ScrollToTop />
      <Routes>
        {/* Public: players register with the link; no organiser login. */}
        <Route path="/register/:socialId?" element={<RegisterRoute />} />
        <Route path="/start" element={<StartRoute signedIn={role !== null} />} />

        {/* Signed out: the login page on any other path (logging in keeps the page). */}
        {role === null && <Route path="*" element={<LoginPage onLogin={handleLogin} onOpenSession={navigate} />} />}

        {/* Drinks-only login: the drinks pages; anything else goes to /drinks. */}
        {role === 'drinks' && (
          <Route element={<DrinksLayout onLogout={handleLogout} onLogin={handleLogin} authExpired={authExpired} />}>
            <Route path="drinks" element={<DrinkSocialsRoute />} />
            <Route path="drinks/catalog" element={<DrinkCatalogRoute />} />
            <Route path="drinks/:socialId" element={<SocialDrinksRoute />} />
            <Route path="*" element={<Navigate to="/drinks" replace />} />
          </Route>
        )}

        {/* Admin login: everything. */}
        {role === 'admin' && (
          <Route element={<OrganiserLayout onLogout={handleLogout} onLogin={handleLogin} authExpired={authExpired} />}>
            <Route index element={<DashboardRoute />} />
            <Route path="debt" element={<DebtRoute />} />
            <Route path="drinks" element={<DrinkSocialsRoute />} />
            <Route path="drinks/catalog" element={<DrinkCatalogRoute />} />
            <Route path="drinks/:socialId" element={<SocialDrinksRoute />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        )}
      </Routes>
    </>
  );
};

const Root: React.FC = () => (
  <ErrorBoundary>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
          <VersionFooter version={__APP_VERSION__} />
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </ErrorBoundary>
);

/** The routes without a router, for rendering under another router (e.g. MemoryRouter in checks). */
export { App };

export default Root;
