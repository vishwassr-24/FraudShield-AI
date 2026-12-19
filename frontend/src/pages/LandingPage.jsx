import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Cloud, Lock, ShieldCheck } from 'lucide-react';

export function LandingPage() {
  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <header className="topbar">
        <div className="brand-block" style={{ paddingInline: 0 }}>
          <div className="brand-logo" aria-hidden="true">
            <ShieldCheck size={20} />
          </div>
          <div>
            <span className="brand-name">FraudShield AI</span>
            <span className="brand-sub">Intelligent Financial Fraud Detection System</span>
          </div>
        </div>
        <nav aria-label="Public navigation" style={{ display: 'flex', gap: '0.75rem' }}>
          <Link to="/login" className="btn btn-primary">
            <span>Sign in to Monitor</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </nav>
      </header>

      <main className="main-content" style={{ flex: 1 }}>
        <section style={{ paddingBlock: '2rem 1.5rem', maxWidth: '820px' }}>
          <span className="badge badge-neutral" style={{ marginBottom: '0.75rem' }}>
            AWS Winter League 2026 • Serverless Decision-Support Platform
          </span>
          <h1 id="main-heading" tabIndex={-1} style={{ fontSize: '2.25rem', lineHeight: 1.2, margin: '0 0 1rem' }}>
            Explainable Transaction Risk Monitoring Built on Serverless AWS
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '1.05rem', marginBottom: '1.5rem' }}>
            FraudShield AI analyzes synthetic financial transaction events using a deterministic,
            rule-based risk engine (0–100 points), generates transparent factor explanations,
            creates high-risk investigation alerts, and persists audit trails in Amazon DynamoDB.
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Link to="/login" className="btn btn-primary">
              <span>Launch Analyst Console</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section aria-label="Platform capabilities" className="kpi-grid" style={{ marginTop: '1rem' }}>
          <article className="card">
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CheckCircle2 size={18} style={{ color: 'var(--risk-low)' }} aria-hidden="true" />
              Explainable 5-Factor Engine
            </h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '0.92rem' }}>
              Weighted sum across Unusual Amount (25), High Frequency (20), New Device (20),
              Unusual Location (20), and Failed Attempts (15). Never a black-box probability.
            </p>
          </article>

          <article className="card">
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Cloud size={18} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              Serverless AWS Stack
            </h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '0.92rem' }}>
              React + Vite on S3/CloudFront (OAC), API Gateway, Node.js Lambda functions, DynamoDB
              tables, Cognito RBAC, and fault-isolated SNS alerts.
            </p>
          </article>

          <article className="card">
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Lock size={18} style={{ color: 'var(--risk-medium)' }} aria-hidden="true" />
              Synthetic Data Only
            </h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '0.92rem' }}>
              Strictly decision-support monitoring on synthetic demo data. Not a payment gateway,
              never processes real money, and never claims real-time payment blocking.
            </p>
          </article>
        </section>
      </main>
    </div>
  );
}
