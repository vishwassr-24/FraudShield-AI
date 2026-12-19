import { useEffect, useMemo, useState } from 'react';
import { Globe2, MapPin } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchTransactions } from '../services/api.js';
import { RiskBadge } from '../components/RiskBadge.jsx';

export function LocationIntelligencePage() {
  const { session } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchTransactions(session)
      .then((res) => {
        if (active) setTransactions(res.transactions || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load location data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const locationStats = useMemo(() => {
    const map = new Map();
    for (const txn of transactions) {
      const key = txn.location || 'Unknown';
      const entry = map.get(key) || {
        location: key,
        total: 0,
        unusualCount: 0,
        highRiskCount: 0,
        scoreSum: 0,
        customers: new Set(),
      };
      entry.total += 1;
      if (txn.locationStatus === 'Unusual') entry.unusualCount += 1;
      if (txn.riskLevel === 'High') entry.highRiskCount += 1;
      entry.scoreSum += Number(txn.riskScore || 0);
      entry.customers.add(txn.customerId);
      map.set(key, entry);
    }

    return Array.from(map.values())
      .map((item) => ({
        ...item,
        avgScore: Math.round(item.scoreSum / item.total),
        customerCount: item.customers.size,
      }))
      .sort((a, b) => b.avgScore - a.avgScore || b.total - a.total);
  }, [transactions]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 id="main-heading" tabIndex={-1}>
            Location Intelligence
          </h1>
          <p className="page-subtitle">
            Geographic transaction distribution, unusual location flags, and regional risk averages.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert-banner alert-banner-error" role="alert">
          {error}
        </div>
      )}

      <section className="kpi-grid" aria-label="Location overview">
        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Distinct Locations</span>
            <Globe2 size={18} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          </div>
          <div className="kpi-value">{locationStats.length}</div>
        </article>
        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Flagged Unusual Events</span>
            <MapPin size={18} style={{ color: 'var(--risk-high)' }} aria-hidden="true" />
          </div>
          <div className="kpi-value">
            {transactions.filter((t) => t.locationStatus === 'Unusual').length}
          </div>
        </article>
      </section>

      <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="locations-caption">
        <table className="data-table">
          <caption id="locations-caption">Regional Risk Breakdown</caption>
          <thead>
            <tr>
              <th scope="col">Location</th>
              <th scope="col">Transactions</th>
              <th scope="col">Unique Customers</th>
              <th scope="col">Unusual Flags</th>
              <th scope="col">High-Risk Count</th>
              <th scope="col">Average Risk Score</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="hint">Loading locations...</td>
              </tr>
            ) : locationStats.length === 0 ? (
              <tr>
                <td colSpan={6} className="hint">No location records found.</td>
              </tr>
            ) : (
              locationStats.map((loc) => {
                const level = loc.avgScore >= 60 ? 'High' : loc.avgScore >= 30 ? 'Medium' : 'Low';
                return (
                  <tr key={loc.location}>
                    <td><strong>{loc.location}</strong></td>
                    <td>{loc.total}</td>
                    <td>{loc.customerCount}</td>
                    <td>{loc.unusualCount}</td>
                    <td>{loc.highRiskCount}</td>
                    <td>
                      <RiskBadge level={level} score={loc.avgScore} />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
