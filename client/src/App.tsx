import React, { useCallback, useEffect, useState } from 'react';
import { listSocials, updatePayment } from './api';
import DebtPage from './components/DebtPage';
import OwedSummary from './components/OwedSummary';
import SelfRegisterPage from './components/SelfRegisterPage';
import SocialForm from './components/SocialForm';
import SocialList from './components/SocialList';
import { Payment, SocialSummary } from './types';

type Route = 'dashboard' | 'debt' | 'register';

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
  const { isRegisterRoute } = parseRegisterRoute(pathname);
  if (isRegisterRoute) return 'register';
  return 'dashboard';
}

const App: React.FC = () => {
  const [currentRoute, setCurrentRoute] = useState<Route>(parseRoute(window.location.pathname));
  const { socialId } = parseRegisterRoute(window.location.pathname);

  // Listen for back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      setCurrentRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((route: Route, path: string) => {
    window.history.pushState({}, '', path);
    setCurrentRoute(route);
  }, []);

  const [socials, setSocials] = useState<SocialSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSocials = useCallback(async () => {
    try {
      setError(null);
      const data = await listSocials();
      setSocials(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load socials');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (currentRoute === 'register') return;
    void loadSocials();
  }, [currentRoute, loadSocials]);

  if (currentRoute === 'register') {
    return <SelfRegisterPage socialId={socialId} />;
  }

  const handleTogglePaid = async (payment: Payment) => {
    try {
      setError(null);
      await updatePayment(payment.id, { paid: !payment.paid });
      await loadSocials();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update payment');
    }
  };

  const navLink = (route: Route, label: string, path: string) => (
    <button
      type="button"
      onClick={() => navigate(route, path)}
      className={currentRoute === route ? 'primary' : ''}
    >
      {label}
    </button>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1>Badminton Social Tracker</h1>
            <p className="app-subtitle">
              Track who owes you for sessions, split costs by formula, or set a fixed price to see
              potential profit.
            </p>
          </div>
          <nav className="app-nav">
            {navLink('dashboard', 'Dashboard', '/')}
            {navLink('debt', 'Debts', '/debt')}
          </nav>
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}

      {currentRoute === 'debt' ? (
        <DebtPage socials={socials} onTogglePaid={handleTogglePaid} />
      ) : (
        <>
          <OwedSummary socials={socials} onTogglePaid={handleTogglePaid} />

          <div className="main-grid">
            <SocialForm onCreated={loadSocials} />
            <div>
              {loading ? (
                <div className="card">Loading socials...</div>
              ) : (
                <SocialList
                  socials={socials}
                  onChanged={loadSocials}
                  onTogglePaid={handleTogglePaid}
                />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default App;
