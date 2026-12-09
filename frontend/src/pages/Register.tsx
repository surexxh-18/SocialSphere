import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LoaderCircle, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, ApiClientError } from '../services/api';
import { AuthFormSkeleton } from '../components/common/Skeleton';
import { AuthLayout } from '../components/common/AuthLayout';

export function Register() {
  const { user, loading, setupInitialized, setSessionFromAuth } = useAuth();
  const showSkeleton = loading && setupInitialized === null;
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setupSecret, setSetupSecret] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.register({
        username: username.trim(),
        displayName: displayName.trim(),
        password,
      }, setupInitialized === false ? setupSecret : undefined);
      setSetupSecret('');
      await setSessionFromAuth(res.user, res.csrfToken);
      navigate('/dashboard');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Registration failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <header className="mb-5">
        <h1 className="meshly-auth-heading">
          {setupInitialized === false ? 'Host Admin Setup' : 'Create your account'}
        </h1>
        <p className="meshly-auth-subheading">
          {setupInitialized === false
            ? 'Set up the first account for this Meshly host.'
            : 'Join your private circle on Meshly.'}
        </p>
      </header>

      {setupInitialized === false && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#268D88]/30 bg-[#197278]/10 p-3 text-xs text-[#A7B5B3]">
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#268D88]" />
          <span>
            You are creating the first account, which will be the Host Admin. Enter the one-time
            setup secret configured by the host administrator.
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-400/30 bg-red-500/10 px-3.5 py-3 text-sm text-red-300"
        >
          {error}
        </div>
      )}

      {showSkeleton ? (
        <AuthFormSkeleton fieldCount={setupInitialized === false ? 5 : 4} />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" aria-busy={submitting}>
          {setupInitialized === false && (
            <div>
              <label htmlFor="register-setup-secret" className="meshly-form-label">
                One-time Host Setup Secret
              </label>
              <input
                id="register-setup-secret"
                type="password"
                autoComplete="off"
                required
                minLength={32}
                value={setupSecret}
                onChange={(e) => setSetupSecret(e.target.value)}
                placeholder="Provided by the host administrator"
                className="meshly-auth-input"
              />
              <p className="mt-1.5 text-[11px] text-[#A7B5B3]">
                This secret is sent only for initial setup and is not saved in your account.
              </p>
            </div>
          )}
          <div>
            <label htmlFor="register-username" className="meshly-form-label">
              Username
            </label>
            <input
              id="register-username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              required
              minLength={3}
              maxLength={24}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. alex_99"
              className="meshly-auth-input"
            />
            <p className="mt-1.5 text-[11px] text-[#A7B5B3]">
              Letters, numbers, underscores (3-24 chars)
            </p>
          </div>

          <div>
            <label htmlFor="register-display-name" className="meshly-form-label">
              Display Name
            </label>
            <input
              id="register-display-name"
              type="text"
              autoComplete="name"
              required
              minLength={2}
              maxLength={40}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Alex"
              className="meshly-auth-input"
            />
          </div>

          <div>
            <label htmlFor="register-password" className="meshly-form-label">
              Password
            </label>
            <div className="relative">
              <input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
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

          <div>
            <label htmlFor="register-confirm-password" className="meshly-form-label">
              Confirm Password
            </label>
            <div className="relative">
              <input
                id="register-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="meshly-auth-input meshly-auth-input-password"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((shown) => !shown)}
                aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                aria-pressed={showConfirmPassword}
                className="meshly-password-toggle"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button type="submit" disabled={submitting} className="meshly-primary-button">
            {submitting && <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>
      )}

      <p className="meshly-auth-footer">
        Already have an account? <Link to="/login">Log In</Link>
      </p>
    </AuthLayout>
  );
}

