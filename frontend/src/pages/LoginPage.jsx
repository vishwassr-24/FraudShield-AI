import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function LoginPage() {
  const { login, authMode } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('analyst@fraudshield.demo');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Fraud Analyst');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isCognito = authMode === 'cognito';

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address (e.g., analyst@fraudshield.demo).');
      return;
    }
    if (isCognito && !password) {
      setError('Password is required for Amazon Cognito authentication.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await login({ email, password, role });
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: '1.5rem' }}>
      <main className="card" style={{ width: '100%', maxWidth: '460px' }}>
        <div className="brand-block" style={{ paddingInline: 0, marginBottom: '1rem' }}>
          <div className="brand-logo" aria-hidden="true">
            <ShieldCheck size={22} />
          </div>
          <div>
            <h1 id="main-heading" tabIndex={-1} style={{ margin: 0, fontSize: '1.35rem' }}>
              Sign in to FraudShield AI
            </h1>
            <span className="brand-sub">
              {isCognito ? 'Amazon Cognito Authentication' : 'Local Demo Session (Cognito-Ready RBAC)'}
            </span>
          </div>
        </div>

        <div className="alert-banner alert-banner-info" style={{ fontSize: '0.86rem' }}>
          Synthetic monitoring demo only. Backend routes enforce role headers locally and
          Amazon Cognito JWT groups in AWS.
        </div>

        {error && (
          <div className="alert-banner alert-banner-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="field" style={{ marginBottom: '1rem' }}>
            <label htmlFor="login-email">
              Operator Email <span aria-hidden="true">*</span>
            </label>
            <span id="login-email-hint" className="hint">
              Use any synthetic operator email, e.g. analyst@fraudshield.demo
            </span>
            <input
              id="login-email"
              name="email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError('');
              }}
              required
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby="login-email-hint"
            />
          </div>

          {isCognito ? (
            <div className="field" style={{ marginBottom: '1.25rem' }}>
              <label htmlFor="login-password">
                Password <span aria-hidden="true">*</span>
              </label>
              <input
                id="login-password"
                name="password"
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
          ) : (
            <fieldset className="fieldset-reset" style={{ marginBottom: '1.25rem' }}>
              <legend className="field-legend">Role Access Level</legend>
              <div className="radio-row">
                <label className="radio-option">
                  <input
                    type="radio"
                    name="role"
                    value="Fraud Analyst"
                    checked={role === 'Fraud Analyst'}
                    onChange={(e) => setRole(e.target.value)}
                  />
                  <span>Fraud Analyst</span>
                </label>
                <label className="radio-option">
                  <input
                    type="radio"
                    name="role"
                    value="Administrator"
                    checked={role === 'Administrator'}
                    onChange={(e) => setRole(e.target.value)}
                  />
                  <span>Administrator</span>
                </label>
              </div>
            </fieldset>
          )}

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in to Console'}
          </button>
        </form>

        <p style={{ marginTop: '1rem', marginBottom: 0, textAlign: 'center', fontSize: '0.88rem' }}>
          <Link to="/">Back to public landing page</Link>
        </p>
      </main>
    </div>
  );
}
