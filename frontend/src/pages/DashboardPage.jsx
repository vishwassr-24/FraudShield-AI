import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  Clock,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchDashboardSummary } from '../services/api.js';
import { RiskBadge } from '../components/RiskBadge.jsx';

const RISK_COLORS = {
  Low: '#10b981',
  Medium: '#f59e0b',
  High: '#ef4444',
};

export function DashboardPage() {
  const { session } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSummary = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchDashboardSummary(session);
      setData(res);
    } catch (err) {
      setError(err.message || 'Unable to load dashboard summary.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
  }, []);

  const summary = data?.summary || {
    totalTransactions: 0,
    suspiciousTransactions: 0,
    highRiskTransactions: 0,
    pendingInvestigations: 0,
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 id="main-heading" tabIndex={-1}>
            Risk Operations Dashboard
          </h1>
          <p className="page-subtitle">
            Live metrics aggregated from backend storage (DynamoDB / Local V1 Store).
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={loadSummary} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <Link to="/analyze" className="btn btn-primary">
            Analyze Transaction
          </Link>
        </div>
      </div>

      {error && (
        <div className="alert-banner alert-banner-error" role="alert">
          {error}
        </div>
      )}

      <section aria-label="Key risk indicators" className="kpi-grid">
        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Total Transactions</span>
            <Activity size={18} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          </div>
          <div className="kpi-value">{summary.totalTransactions}</div>
        </article>

        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Suspicious Transactions</span>
            <AlertOctagon size={18} style={{ color: 'var(--risk-medium)' }} aria-hidden="true" />
          </div>
          <div className="kpi-value">{summary.suspiciousTransactions}</div>
        </article>

        <article className="card kpi-card">
          <div className="kpi-label">
            <span>High-Risk (Score ≥ 60)</span>
            <ShieldAlert size={18} style={{ color: 'var(--risk-high)' }} aria-hidden="true" />
          </div>
          <div className="kpi-value">{summary.highRiskTransactions}</div>
        </article>

        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Pending Investigations</span>
            <Clock size={18} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          </div>
          <div className="kpi-value">{summary.pendingInvestigations}</div>
        </article>
      </section>

      <div className="grid-2">
        <figure className="card" style={{ margin: 0 }}>
          <h2 className="card-title">Transaction Volume Over Time</h2>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <LineChart data={data?.volumeOverTime || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} />
                <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                  }}
                />
                <Legend />
                <Line type="monotone" dataKey="total" name="Total" stroke="#38bdf8" strokeWidth={2} />
                <Line
                  type="monotone"
                  dataKey="suspicious"
                  name="Suspicious"
                  stroke="#ef4444"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <figcaption className="hint">Daily total vs. suspicious transaction counts.</figcaption>
        </figure>

        <figure className="card" style={{ margin: 0 }}>
          <h2 className="card-title">Risk Level Distribution</h2>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={data?.riskDistribution || []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={92}
                  paddingAngle={3}
                >
                  {(data?.riskDistribution || []).map((entry) => (
                    <Cell key={entry.name} fill={RISK_COLORS[entry.name] || '#64748b'} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                  }}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <figcaption className="hint">Classification breakdown: Low (0–29), Medium (30–59), High (60–100).</figcaption>
        </figure>
      </div>

      <div className="grid-2">
        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h2 className="card-title" style={{ margin: 0 }}>Recent Suspicious Transactions</h2>
            <Link to="/transactions" className="hint">View all</Link>
          </div>
          <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="recent-txns-caption">
            <table className="data-table" style={{ minInlineSize: '480px' }}>
              <caption id="recent-txns-caption" className="visually-hidden">
                Recent Medium and High risk transactions
              </caption>
              <thead>
                <tr>
                  <th scope="col">Transaction</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Risk</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {(data?.recentHighRiskTransactions || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="hint">No suspicious transactions recorded yet.</td>
                  </tr>
                ) : (
                  (data?.recentHighRiskTransactions || []).map((txn) => (
                    <tr key={txn.transactionId}>
                      <td>
                        <strong>{txn.transactionId}</strong>
                        <div className="hint">{txn.customerId}</div>
                      </td>
                      <td>
                        {txn.amount} {txn.currency}
                      </td>
                      <td>
                        <RiskBadge level={txn.riskLevel} score={txn.riskScore} />
                      </td>
                      <td>
                        <span className="badge badge-neutral">{txn.status}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h2 className="card-title" style={{ margin: 0 }}>Recent Fraud Alerts</h2>
            <Link to="/alerts" className="hint">Manage alerts</Link>
          </div>
          {(data?.recentAlerts || []).length === 0 ? (
            <p className="hint">No high-risk alerts generated yet.</p>
          ) : (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.65rem' }}>
              {(data?.recentAlerts || []).map((alert) => (
                <li
                  key={alert.alertId}
                  style={{
                    padding: '0.75rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <strong>{alert.alertId}</strong>
                    <RiskBadge level="High" score={alert.riskScore} />
                  </div>
                  <p className="hint" style={{ margin: '0.35rem 0' }}>{alert.summary}</p>
                  <span className="badge badge-neutral">Status: {alert.status}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
