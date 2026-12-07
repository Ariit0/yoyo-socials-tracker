import React, { useState } from 'react';
import LoginForm from './LoginForm';
import Modal from '../atoms/Modal';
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
    <Modal title="Session expired">
      <Typography>
        Your authentication token has expired. Please log in again.
      </Typography>
      <LoginForm onLogin={handleLogin} error={error} loading={loading} compact />
    </Modal>
  );
};

export default AuthExpiredModal;
