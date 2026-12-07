import React, { useState } from 'react';
import LoginForm from './LoginForm';
import Typography from '../atoms/Typography';

interface AuthExpiredModalProps {
  onLogin: (token: string) => void;
}

const AuthExpiredModal: React.FC<AuthExpiredModalProps> = ({ onLogin }) => {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (username: string, password: string) => {
    setLoading(true);
    setError('');
    try {
      const { login } = await import('../../api');
      const { token } = await login(username, password);
      onLogin(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <Typography variant="h2">Session expired</Typography>
        <p>Your authentication token has expired. Please log in again.</p>

        {error && <p className="error-message">{error}</p>}

        <LoginForm onLogin={handleLogin} />
      </div>
    </div>
  );
};

export default AuthExpiredModal;
