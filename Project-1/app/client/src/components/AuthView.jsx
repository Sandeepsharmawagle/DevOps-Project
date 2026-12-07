import { useState } from 'react';
import { apiRequest } from '../api';

export default function AuthView({ onAuthenticated }) {
  const [mode, setMode] = useState('signup');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const endpoint = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const payload =
        mode === 'signup' ? { fullName, email, password } : { email, password };
      await apiRequest(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      await onAuthenticated();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-shell">
      <div className="card">
        <div className="segmented" role="tablist">
          <button
            type="button"
            className={mode === 'signup' ? 'active' : ''}
            onClick={() => {
              setMode('signup');
              setError('');
            }}
          >
            Create Account
          </button>
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Sign In
          </button>
        </div>

        <form className="stack" onSubmit={handleSubmit}>
          <div>
            <h2 style={{ margin: '0 0 4px', fontSize: '1.15rem' }}>
              {mode === 'signup' ? 'Get started' : 'Welcome back'}
            </h2>
            <p className="muted">
              {mode === 'signup'
                ? 'Your account is persisted in private Amazon RDS.'
                : 'Sign in to view and upload files to S3.'}
            </p>
          </div>

          {mode === 'signup' && (
            <div className="field">
              <label htmlFor="fullName">Full name</label>
              <input
                id="fullName"
                className="input"
                type="text"
                placeholder="Alex Rivera"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                minLength={2}
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              className="input"
              type="email"
              placeholder="alex@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              className="input"
              type="password"
              placeholder="Minimum 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={mode === 'signup' ? 8 : 1}
            />
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <button className="btn btn-primary" type="submit" disabled={submitting}>
            {submitting
              ? 'Please wait...'
              : mode === 'signup'
                ? 'Create Account'
                : 'Sign In'}
          </button>
        </form>
      </div>

      <div className="flow-strip" aria-label="Application pipeline">
        <span className="flow-chip">1. Signup (RDS)</span>
        <span className="flow-chip">2. Account</span>
        <span className="flow-chip">3. Upload (S3 + SQS)</span>
        <span className="flow-chip">4. Render Back</span>
      </div>
    </section>
  );
}
