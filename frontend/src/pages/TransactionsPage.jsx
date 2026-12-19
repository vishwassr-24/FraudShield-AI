import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Search, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchTransactions, requestBedrockExplanation } from '../services/api.js';
import { RiskBadge } from '../components/RiskBadge.jsx';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function TransactionsPage() {
  const { session } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortBy, setSortBy] = useState({ key: 'createdAt', dir: 'descending' });
  const [selectedTxn, setSelectedTxn] = useState(null);
  const [bedrockState, setBedrockState] = useState({ loading: false, text: '', error: '' });

  const loadTransactions = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchTransactions(session, {
        riskLevel: riskFilter,
        status: statusFilter,
        search,
      });
      setTransactions(res.transactions || []);
    } catch (err) {
      setError(err.message || 'Failed to load transactions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransactions();
  }, [riskFilter, statusFilter]);

  const sortedTransactions = useMemo(() => {
    const dir = sortBy.dir === 'ascending' ? 1 : -1;
    return [...transactions].sort((a, b) => {
      if (sortBy.key === 'amount' || sortBy.key === 'riskScore') {
        return dir * (Number(a[sortBy.key]) - Number(b[sortBy.key]));
      }
      return dir * collator.compare(String(a[sortBy.key] || ''), String(b[sortBy.key] || ''));
    });
  }, [transactions, sortBy]);

  const toggleSort = (key) => {
    setSortBy((prev) => ({
      key,
      dir: prev.key === key && prev.dir === 'ascending' ? 'descending' : 'ascending',
    }));
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadTransactions();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 id="main-heading" tabIndex={-1}>
            Transaction History
          </h1>
          <p className="page-subtitle">
            Search, filter, sort, and inspect explainable risk evaluations.
          </p>
        </div>
      </div>

      <section className="card" style={{ marginBottom: '1rem' }}>
        <search>
          <form onSubmit={handleSearchSubmit} className="form-grid" style={{ alignItems: 'end' }}>
            <div className="field">
              <label htmlFor="txn-search">Search ID, Customer, Device, or Location</label>
              <input
                id="txn-search"
                type="search"
                className="input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="e.g. TXN-DEMO-1004 or Frankfurt"
              />
            </div>

            <div className="field">
              <label htmlFor="risk-filter">Risk Level</label>
              <select
                id="risk-filter"
                className="select"
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value)}
              >
                <option value="All">All Risk Levels</option>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="status-filter">Review Status</label>
              <select
                id="status-filter"
                className="select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Under Review">Under Review</option>
                <option value="Escalated">Escalated</option>
                <option value="Confirmed Fraud">Confirmed Fraud</option>
                <option value="False Positive">False Positive</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>

            <div>
              <button type="submit" className="btn btn-primary">
                <Search size={16} aria-hidden="true" />
                <span>Apply Filters</span>
              </button>
            </div>
          </form>
        </search>
      </section>

      {error && (
        <div className="alert-banner alert-banner-error" role="alert">
          {error}
        </div>
      )}

      <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="txns-table-caption">
        <table className="data-table">
          <caption id="txns-table-caption">
            Analyzed Synthetic Transactions ({sortedTransactions.length})
          </caption>
          <thead>
            <tr>
              <th scope="col" aria-sort={sortBy.key === 'transactionId' ? sortBy.dir : undefined}>
                <button type="button" className="sort-btn" onClick={() => toggleSort('transactionId')}>
                  <span>Transaction ID</span>
                  <ArrowUpDown size={14} aria-hidden="true" />
                </button>
              </th>
              <th scope="col">Customer</th>
              <th scope="col" aria-sort={sortBy.key === 'amount' ? sortBy.dir : undefined}>
                <button type="button" className="sort-btn" onClick={() => toggleSort('amount')}>
                  <span>Amount</span>
                  <ArrowUpDown size={14} aria-hidden="true" />
                </button>
              </th>
              <th scope="col">Device & Location</th>
              <th scope="col" aria-sort={sortBy.key === 'riskScore' ? sortBy.dir : undefined}>
                <button type="button" className="sort-btn" onClick={() => toggleSort('riskScore')}>
                  <span>Risk Score</span>
                  <ArrowUpDown size={14} aria-hidden="true" />
                </button>
              </th>
              <th scope="col">Status</th>
              <th scope="col">Inspect</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="hint">Loading transactions...</td>
              </tr>
            ) : sortedTransactions.length === 0 ? (
              <tr>
                <td colSpan={7} className="hint">No matching transactions found.</td>
              </tr>
            ) : (
              sortedTransactions.map((txn) => (
                <tr key={txn.transactionId}>
                  <td>
                    <strong>{txn.transactionId}</strong>
                    <div className="hint">{new Date(txn.createdAt).toLocaleString()}</div>
                  </td>
                  <td>{txn.customerId}</td>
                  <td>
                    {txn.amount} {txn.currency}
                  </td>
                  <td>
                    <div>{txn.deviceId} ({txn.deviceStatus})</div>
                    <div className="hint">{txn.location}</div>
                  </td>
                  <td>
                    <RiskBadge level={txn.riskLevel} score={txn.riskScore} />
                  </td>
                  <td>
                    <span className="badge badge-neutral">{txn.status}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        setSelectedTxn(txn);
                        setBedrockState({ loading: false, text: '', error: '' });
                      }}
                    >
                      Details
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selectedTxn && (
        <section className="card" style={{ marginTop: '1rem' }} aria-live="polite">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
            <h2 className="card-title" style={{ margin: 0 }}>
              Transaction Detail: {selectedTxn.transactionId}
            </h2>
            <button type="button" className="btn btn-ghost" onClick={() => setSelectedTxn(null)}>
              Close
            </button>
          </div>
          <p style={{ color: 'var(--text-secondary)' }}>{selectedTxn.explanation}</p>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
            {(selectedTxn.riskFactors || []).length === 0 ? (
              <span className="badge badge-low">No Risk Factors Triggered</span>
            ) : (
              selectedTxn.riskFactors.map((f) => (
                <span key={f.id} className="badge badge-high">
                  {f.label} (+{f.points})
                </span>
              ))
            )}
          </div>

          <div
            style={{
              padding: '0.85rem',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-input)',
              marginBottom: '0.85rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '0.9rem' }}>Level 2 AI Explanation (Optional — Amazon Bedrock)</strong>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={bedrockState.loading}
                onClick={async () => {
                  setBedrockState({ loading: true, text: '', error: '' });
                  try {
                    const res = await requestBedrockExplanation(session, selectedTxn.transactionId);
                    setBedrockState({ loading: false, text: res.narrative, error: '' });
                  } catch (err) {
                    setBedrockState({ loading: false, text: '', error: err.message });
                  }
                }}
              >
                <Sparkles size={15} aria-hidden="true" />
                <span>{bedrockState.loading ? 'Requesting Bedrock...' : 'Generate AI Narrative'}</span>
              </button>
            </div>
            {bedrockState.text && (
              <p style={{ margin: '0.6rem 0 0', color: 'var(--text-primary)' }}>{bedrockState.text}</p>
            )}
            {bedrockState.error && (
              <p className="hint" style={{ margin: '0.6rem 0 0', color: '#fcd34d' }}>
                {bedrockState.error}
              </p>
            )}
          </div>

          <h3 style={{ fontSize: '0.92rem', marginBottom: '0.35rem' }}>Audit Trail</h3>
          <ul style={{ margin: 0, paddingLeft: '1.25rem', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            {(selectedTxn.auditTrail || []).map((entry, idx) => (
              <li key={idx}>
                <strong>{entry.status}</strong> — {entry.notes} ({entry.updatedBy},{' '}
                {new Date(entry.updatedAt).toLocaleString()})
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
