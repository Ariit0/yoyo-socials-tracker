import React, { useCallback } from 'react';
import { login, setAuthToken, clearAuthExpired } from '../api';
import ErrorBanner from '../components/molecules/ErrorBanner';
import LoginForm from '../components/molecules/LoginForm';
import OpenSessionLink from '../components/molecules/OpenSessionLink';
import { setError, useErrorBanner } from '../contexts/ErrorStore';
import { isInstalledApp, sessionPathFromLink } from '../utils/installedApp';

interface LoginPageProps {
  onLogin: (token: string) => void;
  /** Go to a player's session (`/register/…`) from a link pasted into the installed app. */
  onOpenSession: (path: string) => void;
}

const LoginPage: React.FC<LoginPageProps> = ({ onLogin, onOpenSession }) => {
  const { error, dismiss } = useErrorBanner();
  const handleLogin = useCallback(
    async (username: string, password: string) => {
      const { token } = await login(username, password);
      setAuthToken(token);
      clearAuthExpired();
      onLogin(token);
    },
    [onLogin]
  );

  const handleOpenLink = (link: string) => {
    const path = sessionPathFromLink(link, window.location.origin);
    if (path) {
      setError(null);
      onOpenSession(path);
    } else {
      setError("That isn't a session link. Copy the whole link the organiser sent you.");
    }
  };

  return (
    <div className="login-page">
      {isInstalledApp() && <OpenSessionLink onOpen={handleOpenLink} />}
      <LoginForm onLogin={handleLogin} />
      <ErrorBanner message={error} onClose={dismiss} />
    </div>
  );
};

export default LoginPage;
