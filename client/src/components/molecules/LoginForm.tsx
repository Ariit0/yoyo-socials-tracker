import React, { useState } from 'react';
import Button from '../atoms/Button';
import Input from '../atoms/Input';
import Typography from '../atoms/Typography';

interface LoginFormProps {
  onLogin: (username: string, password: string) => Promise<void>;
  error?: string;
  loading?: boolean;
  compact?: boolean;
}

const LoginForm: React.FC<LoginFormProps> = ({
  onLogin,
  error,
  loading = false,
  compact = false,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onLogin(username, password);
  };

  return (
    <>
      {!compact && (
        <Typography
          variant="h2"
          spacing="sm"
          style={{ textAlign: 'center', marginBottom: '1.5rem' }}
        >
          Organiser Login
        </Typography>
      )}
      <form
        className={compact ? 'auth-form' : 'auth-form auth-form--page'}
        onSubmit={handleSubmit}
      >
        {error && (
          <Typography variant="span" style={{ color: '#dc2626', marginBottom: '0.75rem' }}>
            {error}
          </Typography>
        )}
        <div className="auth-form__field">
          <Input
            type="text"
            placeholder="Username"
            value={username}
            onChange={setUsername}
            required
            autoComplete="username"
          />
        </div>
        <div className="auth-form__field">
          <Input
            type="password"
            placeholder="Password"
            value={password}
            onChange={setPassword}
            required
            autoComplete="current-password"
          />
        </div>
        <div className="auth-form__actions">
          <Button variant="primary" type="submit" loading={loading}>
            Sign in
          </Button>
        </div>
      </form>
    </>
  );
};

export default LoginForm;
