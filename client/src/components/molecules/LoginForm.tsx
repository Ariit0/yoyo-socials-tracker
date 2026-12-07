import React, { useState } from 'react';
import Button from '../atoms/Button';
import Input from '../atoms/Input';

interface LoginFormProps {
  onLogin: (username: string, password: string) => Promise<void>;
  error?: string;
  loading?: boolean;
}

const LoginForm: React.FC<LoginFormProps> = ({ onLogin, error, loading = false }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onLogin(username, password);
  };

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      {error && <p className="auth-form__error">{error}</p>}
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
  );
};

export default LoginForm;
