import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchAlerts, updateAlertStatus } from '../services/api.js';
import { RiskBadge } from '../components/RiskBadge.jsx';

const REVIEW_STATUSES = [
  'Pending',
  'Under Review',
  'Escalated',
  'Confirmed Fraud',
  'False Positive',
  'Resolved',
];

export function AlertsPage() {
  const { session } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [nextStatus, setNextStatus] = useState('Under Review');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAlerts = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAlerts(session, { status: statusFilter });
      setAlerts(res.alerts || []);
    } catch (err) {
      setError(err.message || 'Failed to load alerts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, [statusFilter]);

  const startEdit = (alert) => {
    setEditingId(alert.alertId);
    setNextStatus(alert.status);
    setNotes('');
  };

  const handleUpdate = async (e, alertId) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await updateAlertStatus(session, alertId, { status: nextStatus, notes });
      setEditingId(null);
      setNotes('');
      await loadAlerts();
    } catch (err) {
      setError(err.message || 'Failed to update alert status.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 id="main-heading" tabIndex={-1}>
            Fraud Alerts & Review Queue
          </h1>
          <p className="page-subtitle">
            High-risk alerts (score ≥ 60) with auditable analyst status transitions.
          </p>
        </div>

        <div className="field" style={{ minWidth: '200px' }}>
          <label htmlFor="alert-status-filter">Filter by Status</label>
          <select
            id="alert-status-filter"
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="All">All Alerts</option>
            {REVIEW_STATUSES.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="alert-banner alert-banner-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <p className="hint">Loading alerts...</p>
      ) : alerts.length === 0 ? (
        <section className="card">
          <p className="hint" style={{ margin: 0 }}>
            No alerts match the selected filter.
          </p>
        </section>
      ) : (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {alerts.map((alert) => (
            <article key={alert.alertId} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <h2 className="card-title" style={{ marginBottom: '0.2rem' }}>
                    {alert.alertId} • Transaction {alert.transactionId}
                  </h2>
                  <div className="hint">
                    Customer {alert.customerId} • {alert.amount} {alert.currency} • Created{' '}
                    {new Date(alert.createdAt).toLocaleString()}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <RiskBadge level="High" score={alert.riskScore} />
                  <span className="badge badge-neutral">{alert.status}</span>
                </div>
              </div>

              <p style={{ color: 'var(--text-secondary)', margin: '0.75rem 0' }}>
                {alert.summary}
              </p>

              {editingId === alert.alertId ? (
                <form
                  onSubmit={(e) => handleUpdate(e, alert.alertId)}
                  style={{
                    padding: '1rem',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    display: 'grid',
                    gap: '0.75rem',
                  }}
                >
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor={`status-${alert.alertId}`}>New Review Status</label>
                      <select
                        id={`status-${alert.alertId}`}
                        className="select"
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value)}
                      >
                        {REVIEW_STATUSES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor={`notes-${alert.alertId}`}>Investigation Note</label>
                      <input
                        id={`notes-${alert.alertId}`}
                        className="input"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Add synthetic review decision rationale..."
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button type="submit" className="btn btn-primary" disabled={saving}>
                      {saving ? 'Saving...' : 'Save Status & Audit Entry'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => startEdit(alert)}
                  >
                    Update Review Status
                  </button>
                  <span className="hint">
                    Audit entries: {(alert.auditTrail || []).length}
                  </span>
                </div>
              )}

              {(alert.auditTrail || []).length > 0 && (
                <details style={{ marginTop: '0.75rem' }}>
                  <summary style={{ cursor: 'pointer', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    View Audit Trail
                  </summary>
                  <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.2rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                    {alert.auditTrail.map((entry, idx) => (
                      <li key={idx}>
                        <strong>{entry.status}</strong> — {entry.notes || 'No notes'} ({entry.updatedBy},{' '}
                        {new Date(entry.updatedAt).toLocaleString()})
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
