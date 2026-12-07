import React, { useCallback } from 'react';
import { login, setAuthToken, clearAuthExpired } from '../api';
import LoginForm from '../components/molecules/LoginForm';

interface LoginPageProps {
  onLogin: (token: string) => void;
}

const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const handleLogin = useCallback(
    async (username: string, password: string) => {
      const { token } = await login(username, password);
      setAuthToken(token);
      clearAuthExpired();
      onLogin(token);
    },
    [onLogin]
  );

  return <LoginForm onLogin={handleLogin} />;
};

export default LoginPage;
