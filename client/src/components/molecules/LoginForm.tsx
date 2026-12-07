import React, { useState } from 'react';
import Button from '../atoms/Button';
import Typography from '../atoms/Typography';

interface LoginFormProps {
  onLogin: (username: string, password: string) => Promise<void>;
  compact?: boolean;
}

const LoginForm: React.FC<LoginFormProps> = ({ onLogin, compact = false }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await onLogin(username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const inner = (
    <div className="box box-card" style={{ maxWidth: '400px', margin: compact ? '0' : '4rem auto' }}>
      <Typography variant="h2" spacing="xl" style={{ textAlign: 'center' }}>
        Organiser Login
      </Typography>
      <form onSubmit={handleSubmit}>
        {error && <div className="error-banner">{error}</div>}
        <div className="form-field" style={{ marginBottom: '1rem' }}>
          <label htmlFor="login-username">Username</label>
          <input
            id="login-username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            autoComplete="username"
          />
        </div>
        <div className="form-field" style={{ marginBottom: '1rem' }}>
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
        </div>
        <Button variant="primary" fullWidth loading={loading} type="submit">
          {loading ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>
    </div>
  );

  return compact ? inner : <div className="login-container">{inner}</div>;
};

export default LoginForm;
