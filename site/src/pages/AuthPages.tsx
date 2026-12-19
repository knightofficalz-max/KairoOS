import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PublicLayout } from '../components/PublicLayout';
import { PageMeta } from '../components/PageMeta';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/app');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <PageMeta title="Log in" description="Sign in to your KairoOS workspace across Web and Android." />
      <section className="container" style={{ padding: '64px 24px', maxWidth: 460 }}>
        <div className="card">
          <h1 style={{ margin: '0 0 6px', fontSize: '1.75rem' }}>Log in to KairoOS</h1>
          <p style={{ margin: '0 0 20px', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
            Access your shared Web and Android workspace.
          </p>

          {error && (
            <div
              role="alert"
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                marginBottom: 16,
                fontSize: '0.9rem',
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 14 }}>
            <label style={{ display: 'grid', gap: 6, fontSize: '0.88rem' }}>
              Email
              <input
                className="input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
              />
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: '0.88rem' }}>
              Password
              <input
                className="input"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </label>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Log in'}
            </button>
          </form>

          <div style={{ marginTop: 18, fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            New to KairoOS?{' '}
            <Link to="/register" style={{ color: 'var(--accent)', fontWeight: 500 }}>
              Create an account
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register(email, fullName, password, workspaceName);
      navigate('/app');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to register');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <PageMeta title="Create Workspace" description="Provision your personal KairoOS workspace and encrypted AI provider vault." />
      <section className="container" style={{ padding: '64px 24px', maxWidth: 480 }}>
        <div className="card">
          <h1 style={{ margin: '0 0 6px', fontSize: '1.75rem' }}>Create KairoOS Account</h1>
          <p style={{ margin: '0 0 20px', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
            Provision your personal workspace and encrypted AI provider vault.
          </p>

          {error && (
            <div
              role="alert"
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                marginBottom: 16,
                fontSize: '0.9rem',
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 14 }}>
            <label style={{ display: 'grid', gap: 6, fontSize: '0.88rem' }}>
              Full name
              <input
                className="input"
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ada Lovelace"
              />
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: '0.88rem' }}>
              Email
              <input
                className="input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ada@example.com"
              />
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: '0.88rem' }}>
              Workspace name (optional)
              <input
                className="input"
                type="text"
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                placeholder="Research Lab"
              />
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: '0.88rem' }}>
              Password
              <input
                className="input"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </label>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Creating workspace...' : 'Create Workspace'}
            </button>
          </form>

          <div style={{ marginTop: 18, fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            Already have an account?{' '}
            <Link to="/login" style={{ color: 'var(--accent)', fontWeight: 500 }}>
              Log in
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
