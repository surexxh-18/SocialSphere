import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, ApiClientError } from '../services/api';
import { AuthFormSkeleton } from '../components/common/Skeleton';
import { AuthLayout } from '../components/common/AuthLayout';

export function Login() {
  const { user, loading, setSessionFromAuth } = useAuth();
  const showSkeleton = loading;
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await api.login({ username: username.trim(), password });
      await setSessionFromAuth(res.user, res.csrfToken);
      navigate('/dashboard');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Unable to sign in. Check your connection to the host.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <header className="mb-6">
        <h1 className="meshly-auth-heading">Welcome back</h1>
        <p className="meshly-auth-subheading">Log in to your private circle.</p>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-400/30 bg-red-500/10 px-3.5 py-3 text-sm text-red-300"
        >
          {error}
        </div>
      )}

      {showSkeleton ? (
        <AuthFormSkeleton fieldCount={2} />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" aria-busy={submitting}>
          <div>
            <label htmlFor="login-username" className="meshly-form-label">
              Username
            </label>
            <input
              id="login-username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Your username"
              className="meshly-auth-input"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="meshly-form-label">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Your password"
                className="meshly-auth-input meshly-auth-input-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((shown) => !shown)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="meshly-password-toggle"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button type="submit" disabled={submitting} className="meshly-primary-button">
            {submitting && <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
            {submitting ? 'Signing in...' : 'Log In'}
          </button>
        </form>
      )}

      <p className="meshly-auth-footer">
        Don&apos;t have an account? <Link to="/register">Create Account</Link>
      </p>
    </AuthLayout>
  );
}

