import React, { useState } from 'react';
import LoginForm from './LoginForm';
import Modal from '../atoms/Modal';
import Box from '../atoms/Box';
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
      <p>Your authentication token has expired. Please log in again.</p>

      <Typography variant="h3" spacing="sm" style={{ textAlign: 'center' }}>
        Organiser Login
      </Typography>

      <Box variant="card">
        <LoginForm onLogin={handleLogin} error={error} loading={loading} />
      </Box>
    </Modal>
  );
};

export default AuthExpiredModal;
