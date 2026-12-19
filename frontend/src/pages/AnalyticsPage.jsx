import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchTransactions } from '../services/api.js';

export function AnalyticsPage() {
  const { session } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchTransactions(session)
      .then((res) => {
        if (active) setTransactions(res.transactions || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load analytics.');
      });
    return () => {
      active = false;
    };
  }, []);

  const factorCounts = useMemo(() => {
    const counts = new Map([
      ['Unusual Amount', 0],
      ['High Frequency', 0],
      ['New Device', 0],
      ['Unusual Location', 0],
      ['Failed Attempts', 0],
    ]);

    for (const txn of transactions) {
      for (const f of txn.riskFactors || []) {
        counts.set(f.label, (counts.get(f.label) || 0) + 1);
      }
    }

    return Array.from(counts.entries()).map(([factor, triggers]) => ({ factor, triggers }));
  }, [transactions]);

  const statusBreakdown = useMemo(() => {
    const map = new Map();
    for (const txn of transactions) {
      const s = txn.status || 'Unknown';
      map.set(s, (map.get(s) || 0) + 1);
    }
    return Array.from(map.entries()).map(([status, count]) => ({ status, count }));
  }, [transactions]);

  const avgScore = useMemo(() => {
    if (transactions.length === 0) return 0;
    const sum = transactions.reduce((acc, t) => acc + Number(t.riskScore || 0), 0);
    return Math.round((sum / transactions.length) * 10) / 10;
  }, [transactions]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 id="main-heading" tabIndex={-1}>
            Risk Analytics
          </h1>
          <p className="page-subtitle">
            Rule trigger frequency, review outcomes, and portfolio score metrics.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert-banner alert-banner-error" role="alert">
          {error}
        </div>
      )}

      <section className="kpi-grid" aria-label="Portfolio analytics summary">
        <article className="card kpi-card">
          <div className="kpi-label"><span>Evaluated Transactions</span></div>
          <div className="kpi-value">{transactions.length}</div>
        </article>
        <article className="card kpi-card">
          <div className="kpi-label"><span>Average Risk Score</span></div>
          <div className="kpi-value">{avgScore} / 100</div>
        </article>
        <article className="card kpi-card">
          <div className="kpi-label"><span>Confirmed Fraud Cases</span></div>
          <div className="kpi-value">
            {transactions.filter((t) => t.status === 'Confirmed Fraud').length}
          </div>
        </article>
      </section>

      <div className="grid-2">
        <figure className="card" style={{ margin: 0 }}>
          <h2 className="card-title">Rule Trigger Frequency</h2>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={factorCounts}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="factor" stroke="#94a3b8" fontSize={11} />
                <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                  }}
                />
                <Legend />
                <Bar dataKey="triggers" name="Times Triggered" fill="#38bdf8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <figcaption className="hint">Frequency of each deterministic rule firing across analyzed transactions.</figcaption>
        </figure>

        <figure className="card" style={{ margin: 0 }}>
          <h2 className="card-title">Review Outcome Distribution</h2>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={statusBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="status" stroke="#94a3b8" fontSize={11} />
                <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                  }}
                />
                <Legend />
                <Bar dataKey="count" name="Transactions" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <figcaption className="hint">Current analyst review disposition counts.</figcaption>
        </figure>
      </div>
    </div>
  );
}
