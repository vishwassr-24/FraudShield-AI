import { useEffect, useState } from 'react';
import { FolderPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import {
  createInvestigation,
  fetchInvestigations,
  fetchTransactions,
  updateInvestigation,
} from '../services/api.js';

const CASE_STATUSES = [
  'Open',
  'In Progress',
  'Escalated',
  'Closed - Confirmed Fraud',
  'Closed - False Positive',
];

export function InvestigationCenterPage() {
  const { session } = useAuth();
  const [cases, setCases] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [newTxnId, setNewTxnId] = useState('');
  const [newNote, setNewNote] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editStatus, setEditStatus] = useState('In Progress');
  const [editAssignee, setEditAssignee] = useState('');
  const [editNote, setEditNote] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [invRes, txnRes] = await Promise.all([
        fetchInvestigations(session, { status: statusFilter }),
        fetchTransactions(session),
      ]);
      setCases(invRes.investigations || []);
      const suspicious = (txnRes.transactions || []).filter((t) => t.riskLevel !== 'Low');
      setTransactions(suspicious);
      if (!newTxnId && suspicious[0]) {
        setNewTxnId(suspicious[0].transactionId);
      }
    } catch (err) {
      setError(err.message || 'Failed to load investigations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleOpenCase = async (e) => {
    e.preventDefault();
    if (!newTxnId) return;
    setCreating(true);
    setError('');
    try {
      await createInvestigation(session, {
        transactionId: newTxnId,
        note: newNote,
        assignedTo: session?.email,
      });
      setNewNote('');
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to open investigation.');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateCase = async (e, investigationId) => {
    e.preventDefault();
    setError('');
    try {
      await updateInvestigation(session, investigationId, {
        status: editStatus,
        assignedTo: editAssignee,
        note: editNote,
      });
      setEditingId(null);
      setEditNote('');
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to update case.');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 id="main-heading" tabIndex={-1}>
            Investigation Center
          </h1>
          <p className="page-subtitle">
            Manage analyst case assignments, investigation notes, and auditable case resolutions.
          </p>
        </div>

        <div className="field" style={{ minWidth: '210px' }}>
          <label htmlFor="case-filter">Filter Cases</label>
          <select
            id="case-filter"
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="All">All Cases</option>
            {CASE_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="alert-banner alert-banner-error" role="alert">
          {error}
        </div>
      )}

      <section className="card" style={{ marginBottom: '1.25rem' }}>
        <h2 className="card-title">Open New Investigation Case</h2>
        <form onSubmit={handleOpenCase} className="form-grid" style={{ alignItems: 'end' }}>
          <div className="field">
            <label htmlFor="case-txn-select">Flagged Transaction</label>
            <select
              id="case-txn-select"
              className="select"
              value={newTxnId}
              onChange={(e) => setNewTxnId(e.target.value)}
            >
              {transactions.length === 0 ? (
                <option value="">No Medium/High transactions available</option>
              ) : (
                transactions.map((t) => (
                  <option key={t.transactionId} value={t.transactionId}>
                    {t.transactionId} — {t.riskLevel} ({t.riskScore}/100) • {t.customerId}
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="field">
            <label htmlFor="case-init-note">Initial Analyst Note</label>
            <input
              id="case-init-note"
              className="input"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Reason for opening investigation..."
            />
          </div>
          <div>
            <button type="submit" className="btn btn-primary" disabled={creating || !newTxnId}>
              <FolderPlus size={16} aria-hidden="true" />
              <span>{creating ? 'Opening...' : 'Open Investigation'}</span>
            </button>
          </div>
        </form>
      </section>

      {loading ? (
        <p className="hint">Loading cases...</p>
      ) : cases.length === 0 ? (
        <section className="card">
          <p className="hint" style={{ margin: 0 }}>No investigation cases match the filter.</p>
        </section>
      ) : (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {cases.map((inv) => (
            <article key={inv.investigationId} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <h2 className="card-title" style={{ marginBottom: '0.2rem' }}>
                    {inv.investigationId} • {inv.transactionId}
                  </h2>
                  <div className="hint">
                    Customer {inv.customerId} • Assigned to <strong>{inv.assignedTo}</strong>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <span className={`badge ${inv.priority === 'High' ? 'badge-high' : 'badge-medium'}`}>
                    {inv.priority} Priority
                  </span>
                  <span className="badge badge-neutral">{inv.status}</span>
                </div>
              </div>

              <p style={{ color: 'var(--text-secondary)', margin: '0.75rem 0' }}>{inv.summary}</p>

              {(inv.notes || []).length > 0 && (
                <div style={{ marginBottom: '0.75rem' }}>
                  <h3 style={{ fontSize: '0.88rem', margin: '0 0 0.35rem' }}>Case Notes</h3>
                  <ul style={{ margin: 0, paddingLeft: '1.25rem', color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
                    {inv.notes.map((n, idx) => (
                      <li key={idx}>
                        {n.text} — <span className="hint">{n.author} ({new Date(n.createdAt).toLocaleString()})</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {editingId === inv.investigationId ? (
                <form
                  onSubmit={(e) => handleUpdateCase(e, inv.investigationId)}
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
                      <label htmlFor={`inv-status-${inv.investigationId}`}>Case Status</label>
                      <select
                        id={`inv-status-${inv.investigationId}`}
                        className="select"
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value)}
                      >
                        {CASE_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor={`inv-assignee-${inv.investigationId}`}>Assigned Analyst</label>
                      <input
                        id={`inv-assignee-${inv.investigationId}`}
                        className="input"
                        value={editAssignee}
                        onChange={(e) => setEditAssignee(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor={`inv-note-${inv.investigationId}`}>Append Case Note</label>
                      <input
                        id={`inv-note-${inv.investigationId}`}
                        className="input"
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        placeholder="Add investigation findings..."
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button type="submit" className="btn btn-primary">Save Update</button>
                    <button type="button" className="btn btn-ghost" onClick={() => setEditingId(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setEditingId(inv.investigationId);
                    setEditStatus(inv.status);
                    setEditAssignee(inv.assignedTo || '');
                    setEditNote('');
                  }}
                >
                  Update Case / Add Note
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
