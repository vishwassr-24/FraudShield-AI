import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchTransactions } from '../services/api.js';
import { RiskBadge } from '../components/RiskBadge.jsx';

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function ReportsPage() {
  const { session } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [riskFilter, setRiskFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    fetchTransactions(session, { riskLevel: riskFilter })
      .then((res) => setTransactions(res.transactions || []))
      .catch((err) => setError(err.message || 'Failed to load report data.'))
      .finally(() => setLoading(false));
  }, [riskFilter]);

  const handleDownloadCsv = () => {
    const headers = [
      'transactionId',
      'customerId',
      'amount',
      'currency',
      'deviceId',
      'deviceStatus',
      'location',
      'locationStatus',
      'riskScore',
      'riskLevel',
      'status',
      'createdAt',
      'explanation',
    ];
    const lines = [
      headers.join(','),
      ...transactions.map((t) =>
        headers.map((h) => escapeCsvCell(t[h])).join(',')
      ),
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fraudshield-report-${riskFilter.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 id="main-heading" tabIndex={-1}>
            Compliance & Audit Reports
          </h1>
          <p className="page-subtitle">
            Export synthetic risk audit logs as CSV or print-to-PDF reports.
          </p>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleDownloadCsv}
            disabled={transactions.length === 0}
          >
            <Download size={16} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
            <Printer size={16} aria-hidden="true" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="alert-banner alert-banner-error" role="alert">
          {error}
        </div>
      )}

      <section className="card no-print" style={{ marginBottom: '1rem' }}>
        <div className="field" style={{ maxWidth: '240px' }}>
          <label htmlFor="report-risk-filter">Report Scope (Risk Level)</label>
          <select
            id="report-risk-filter"
            className="select"
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
          >
            <option value="All">All Transactions</option>
            <option value="High">High Risk Only</option>
            <option value="Medium">Medium Risk Only</option>
            <option value="Low">Low Risk Only</option>
          </select>
        </div>
      </section>

      <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="report-table-caption">
        <table className="data-table">
          <caption id="report-table-caption">
            FraudShield AI Synthetic Audit Report ({transactions.length} records)
          </caption>
          <thead>
            <tr>
              <th scope="col">Transaction ID</th>
              <th scope="col">Customer</th>
              <th scope="col">Amount</th>
              <th scope="col">Risk Score</th>
              <th scope="col">Status</th>
              <th scope="col">Explanation</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="hint">Preparing report...</td>
              </tr>
            ) : transactions.length === 0 ? (
              <tr>
                <td colSpan={6} className="hint">No records in selected report scope.</td>
              </tr>
            ) : (
              transactions.map((txn) => (
                <tr key={txn.transactionId}>
                  <td><strong>{txn.transactionId}</strong></td>
                  <td>{txn.customerId}</td>
                  <td>{txn.amount} {txn.currency}</td>
                  <td><RiskBadge level={txn.riskLevel} score={txn.riskScore} /></td>
                  <td>{txn.status}</td>
                  <td style={{ maxWidth: '380px' }}>{txn.explanation}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
