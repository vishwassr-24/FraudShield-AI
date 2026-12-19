import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Play, Sparkles, Upload, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { analyzeTransaction, batchAnalyzeTransactions } from '../services/api.js';
import { RiskBadge } from '../components/RiskBadge.jsx';

const SAMPLE_CSV = `transactionId,customerId,amount,currency,timestamp,deviceId,deviceStatus,location,locationStatus,recentTransactionCount,failedAttempts,customerReferenceAmount
TXN-BATCH-${Math.floor(100 + Math.random() * 899)},CUST-SYN-11,150,USD,2026-12-18T08:00:00.000Z,DEV-SYN-110,Known,Seattle US,Normal,1,0,500
TXN-BATCH-${Math.floor(100 + Math.random() * 899)},CUST-SYN-12,4500,USD,2026-12-18T08:30:00.000Z,DEV-SYN-999,New,Berlin DE,Unusual,7,4,500`;

function generateSyntheticId() {
  return `TXN-${Math.floor(100000 + Math.random() * 900000)}`;
}

const INITIAL_FORM = () => ({
  transactionId: generateSyntheticId(),
  customerId: 'CUST-SYN-10',
  amount: '240',
  currency: 'USD',
  customerReferenceAmount: '500',
  timestamp: new Date().toISOString().slice(0, 16),
  deviceId: 'DEV-SYN-101',
  deviceStatus: 'Known',
  location: 'New York, US',
  locationStatus: 'Normal',
  recentTransactionCount: '1',
  failedAttempts: '0',
});

export function TransactionAnalysisPage() {
  const { session } = useAuth();
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [csvText, setCsvText] = useState('');
  const [batchResult, setBatchResult] = useState(null);
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [batchError, setBatchError] = useState('');

  const updateField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const loadPreset = (preset) => {
    const baseTime = new Date().toISOString().slice(0, 16);
    if (preset === 'low') {
      setForm({
        transactionId: generateSyntheticId(),
        customerId: 'CUST-SYN-01',
        amount: '180',
        currency: 'USD',
        customerReferenceAmount: '500',
        timestamp: baseTime,
        deviceId: 'DEV-SYN-101',
        deviceStatus: 'Known',
        location: 'New York, US',
        locationStatus: 'Normal',
        recentTransactionCount: '1',
        failedAttempts: '0',
      });
    } else if (preset === 'medium') {
      setForm({
        transactionId: generateSyntheticId(),
        customerId: 'CUST-SYN-03',
        amount: '1900',
        currency: 'USD',
        customerReferenceAmount: '500',
        timestamp: baseTime,
        deviceId: 'DEV-SYN-888',
        deviceStatus: 'New',
        location: 'Austin, US',
        locationStatus: 'Normal',
        recentTransactionCount: '2',
        failedAttempts: '0',
      });
    } else {
      setForm({
        transactionId: generateSyntheticId(),
        customerId: 'CUST-SYN-99',
        amount: '4800',
        currency: 'USD',
        customerReferenceAmount: '500',
        timestamp: baseTime,
        deviceId: 'DEV-UNKNOWN-99',
        deviceStatus: 'New',
        location: 'Frankfurt, DE',
        locationStatus: 'Unusual',
        recentTransactionCount: '8',
        failedAttempts: '4',
      });
    }
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    const amount = Number(form.amount);
    const velocity = Number(form.recentTransactionCount);
    const failedAttempts = Number(form.failedAttempts);
    const refAmount = form.customerReferenceAmount ? Number(form.customerReferenceAmount) : undefined;

    if (!form.transactionId.trim() || !form.customerId.trim() || !form.deviceId.trim()) {
      setError('Transaction ID, Customer Reference, and Device ID are required.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Amount must be greater than 0.');
      return;
    }
    if (!Number.isInteger(velocity) || velocity < 0 || !Number.isInteger(failedAttempts) || failedAttempts < 0) {
      setError('Recent transaction count and failed attempts must be non-negative integers.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await analyzeTransaction(session, {
        transactionId: form.transactionId.trim(),
        customerId: form.customerId.trim(),
        amount,
        currency: form.currency,
        customerReferenceAmount: refAmount,
        timestamp: new Date(form.timestamp).toISOString(),
        deviceId: form.deviceId.trim(),
        deviceStatus: form.deviceStatus,
        location: form.location.trim(),
        locationStatus: form.locationStatus,
        recentTransactionCount: velocity,
        failedAttempts,
      });
      setResult(response);
    } catch (err) {
      setError(err.message || 'Analysis failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBatchSubmit = async (event) => {
    event.preventDefault();
    if (!csvText.trim()) {
      setBatchError('Paste CSV rows or select a .csv file first.');
      return;
    }
    setBatchError('');
    setBatchSubmitting(true);
    try {
      const res = await batchAnalyzeTransactions(session, { csv: csvText });
      setBatchResult(res);
    } catch (err) {
      setBatchError(err.message || 'Batch analysis failed.');
    } finally {
      setBatchSubmitting(false);
    }
  };

  const handleCsvFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setBatchError('');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 id="main-heading" tabIndex={-1}>
            Transaction Risk Analysis
          </h1>
          <p className="page-subtitle">
            Submit a synthetic transaction to run the deterministic 5-factor rule engine.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-ghost" onClick={() => loadPreset('low')}>
            <Sparkles size={15} aria-hidden="true" />
            <span>Preset: Normal (Low)</span>
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => loadPreset('medium')}>
            <Sparkles size={15} aria-hidden="true" />
            <span>Preset: Medium (45)</span>
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => loadPreset('high')}>
            <Sparkles size={15} aria-hidden="true" />
            <span>Preset: All 5 Factors (100)</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="alert-banner alert-banner-error" role="alert">
          {error}
        </div>
      )}

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="card">
          <h2 className="card-title">Synthetic Transaction Input</h2>
          <form onSubmit={handleSubmit} aria-labelledby="main-heading">
            <div className="form-grid">
              <div className="field">
                <label htmlFor="txn-id">Transaction ID *</label>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <input
                    id="txn-id"
                    name="transactionId"
                    className="input"
                    value={form.transactionId}
                    onChange={(e) => updateField('transactionId', e.target.value)}
                    required
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => updateField('transactionId', generateSyntheticId())}
                  >
                    New ID
                  </button>
                </div>
              </div>

              <div className="field">
                <label htmlFor="cust-id">Customer Reference *</label>
                <input
                  id="cust-id"
                  name="customerId"
                  className="input"
                  value={form.customerId}
                  onChange={(e) => updateField('customerId', e.target.value)}
                  required
                  spellCheck={false}
                />
              </div>

              <div className="field">
                <label htmlFor="txn-amount">Amount *</label>
                <input
                  id="txn-amount"
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="input"
                  value={form.amount}
                  onChange={(e) => updateField('amount', e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="txn-currency">Currency *</label>
                <select
                  id="txn-currency"
                  name="currency"
                  className="select"
                  value={form.currency}
                  onChange={(e) => updateField('currency', e.target.value)}
                >
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                  <option value="INR">INR</option>
                  <option value="CAD">CAD</option>
                  <option value="AUD">AUD</option>
                  <option value="SGD">SGD</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="ref-amount">Customer Baseline Amount</label>
                <span id="ref-amount-hint" className="hint">
                  Unusual amount triggers above 3× baseline
                </span>
                <input
                  id="ref-amount"
                  name="customerReferenceAmount"
                  type="number"
                  step="1"
                  min="1"
                  className="input"
                  value={form.customerReferenceAmount}
                  onChange={(e) => updateField('customerReferenceAmount', e.target.value)}
                  aria-describedby="ref-amount-hint"
                />
              </div>

              <div className="field">
                <label htmlFor="txn-time">Transaction Timestamp *</label>
                <input
                  id="txn-time"
                  name="timestamp"
                  type="datetime-local"
                  className="input"
                  value={form.timestamp}
                  onChange={(e) => updateField('timestamp', e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="device-id">Device ID *</label>
                <input
                  id="device-id"
                  name="deviceId"
                  className="input"
                  value={form.deviceId}
                  onChange={(e) => updateField('deviceId', e.target.value)}
                  required
                  spellCheck={false}
                />
              </div>

              <fieldset className="fieldset-reset">
                <legend className="field-legend">Device Status</legend>
                <div className="radio-row">
                  <label className="radio-option">
                    <input
                      type="radio"
                      name="deviceStatus"
                      value="Known"
                      checked={form.deviceStatus === 'Known'}
                      onChange={(e) => updateField('deviceStatus', e.target.value)}
                    />
                    <span>Known</span>
                  </label>
                  <label className="radio-option">
                    <input
                      type="radio"
                      name="deviceStatus"
                      value="New"
                      checked={form.deviceStatus === 'New'}
                      onChange={(e) => updateField('deviceStatus', e.target.value)}
                    />
                    <span>New (+20)</span>
                  </label>
                </div>
              </fieldset>

              <div className="field">
                <label htmlFor="txn-location">Location *</label>
                <input
                  id="txn-location"
                  name="location"
                  className="input"
                  value={form.location}
                  onChange={(e) => updateField('location', e.target.value)}
                  required
                />
              </div>

              <fieldset className="fieldset-reset">
                <legend className="field-legend">Location Status</legend>
                <div className="radio-row">
                  <label className="radio-option">
                    <input
                      type="radio"
                      name="locationStatus"
                      value="Normal"
                      checked={form.locationStatus === 'Normal'}
                      onChange={(e) => updateField('locationStatus', e.target.value)}
                    />
                    <span>Normal</span>
                  </label>
                  <label className="radio-option">
                    <input
                      type="radio"
                      name="locationStatus"
                      value="Unusual"
                      checked={form.locationStatus === 'Unusual'}
                      onChange={(e) => updateField('locationStatus', e.target.value)}
                    />
                    <span>Unusual (+20)</span>
                  </label>
                </div>
              </fieldset>

              <div className="field">
                <label htmlFor="txn-velocity">Recent Transaction Count (Velocity) *</label>
                <span id="velocity-hint" className="hint">Triggers High Frequency (+20) at ≥ 5</span>
                <input
                  id="txn-velocity"
                  name="recentTransactionCount"
                  type="number"
                  min="0"
                  step="1"
                  className="input"
                  value={form.recentTransactionCount}
                  onChange={(e) => updateField('recentTransactionCount', e.target.value)}
                  aria-describedby="velocity-hint"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="failed-attempts">Failed Attempts *</label>
                <span id="failed-hint" className="hint">Triggers Failed Attempts (+15) at ≥ 3</span>
                <input
                  id="failed-attempts"
                  name="failedAttempts"
                  type="number"
                  min="0"
                  step="1"
                  className="input"
                  value={form.failedAttempts}
                  onChange={(e) => updateField('failedAttempts', e.target.value)}
                  aria-describedby="failed-hint"
                  required
                />
              </div>
            </div>

            <div style={{ marginTop: '1.25rem', display: 'flex', gap: '0.75rem' }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Play size={16} aria-hidden="true" />
                <span>{submitting ? 'Analyzing...' : 'Analyse Transaction'}</span>
              </button>
            </div>
          </form>
        </section>

        <section className="card" aria-live="polite">
          <h2 className="card-title">Live Risk Evaluation Result</h2>
          {!result ? (
            <p className="hint">
              Submit a synthetic transaction on the left to inspect the deterministic point
              breakdown, risk classification, and alert status.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: '1rem' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  padding: '1rem',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <div className="hint">Deterministic Risk Score</div>
                  <div style={{ fontSize: '2rem', fontWeight: 800 }}>
                    {result.transaction.riskScore} <span className="hint">/ 100 pts</span>
                  </div>
                </div>
                <RiskBadge level={result.transaction.riskLevel} />
              </div>

              <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                {result.transaction.explanation}
              </p>

              {result.alert && (
                <div className="alert-banner alert-banner-error" style={{ marginBottom: 0 }}>
                  <strong>High-Risk Alert Created:</strong> {result.alert.alertId}.{' '}
                  <Link to="/alerts" style={{ color: '#fff', textDecoration: 'underline' }}>
                    Open Fraud Alerts
                  </Link>
                </div>
              )}

              <div>
                <h3 style={{ fontSize: '0.95rem', margin: '0 0 0.5rem' }}>
                  Rule-by-Rule Factor Breakdown
                </h3>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.5rem' }}>
                  {(result.transaction.allFactorChecks || []).map((factor) => (
                    <li
                      key={factor.id}
                      style={{
                        padding: '0.65rem 0.8rem',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-subtle)',
                        background: factor.triggered ? 'rgba(239, 68, 68, 0.08)' : 'var(--bg-input)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
                          {factor.triggered ? (
                            <XCircle size={15} style={{ color: 'var(--risk-high)' }} aria-hidden="true" />
                          ) : (
                            <CheckCircle2 size={15} style={{ color: 'var(--risk-low)' }} aria-hidden="true" />
                          )}
                          {factor.label}
                        </span>
                        <strong>
                          +{factor.points} / {factor.maxPoints} pts
                        </strong>
                      </div>
                      <div className="hint" style={{ marginTop: '0.2rem' }}>{factor.reason}</div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </section>
      </div>

      <section className="card" style={{ marginTop: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <div>
            <h2 className="card-title" style={{ margin: 0 }}>Batch CSV Analysis (Synthetic Data)</h2>
            <p className="hint" style={{ margin: '0.2rem 0 0' }}>
              Upload or paste synthetic CSV rows to evaluate up to 200 transactions in one batch.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setCsvText(SAMPLE_CSV);
              setBatchError('');
            }}
          >
            Load Sample CSV
          </button>
        </div>

        {batchError && (
          <div className="alert-banner alert-banner-error" role="alert">
            {batchError}
          </div>
        )}

        <form onSubmit={handleBatchSubmit} style={{ display: 'grid', gap: '0.75rem' }}>
          <div className="field">
            <label htmlFor="csv-upload">Upload .csv File</label>
            <input
              id="csv-upload"
              type="file"
              accept=".csv,text/csv"
              className="input"
              onChange={handleCsvFile}
            />
          </div>

          <div className="field">
            <label htmlFor="csv-textarea">Or Paste Synthetic CSV Payload</label>
            <textarea
              id="csv-textarea"
              className="textarea"
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="transactionId,customerId,amount,currency,timestamp,deviceId,deviceStatus,location,locationStatus,recentTransactionCount,failedAttempts"
            />
          </div>

          <div>
            <button type="submit" className="btn btn-secondary" disabled={batchSubmitting}>
              <Upload size={16} aria-hidden="true" />
              <span>{batchSubmitting ? 'Processing Batch...' : 'Run Batch CSV Analysis'}</span>
            </button>
          </div>
        </form>

        {batchResult && (
          <div className="alert-banner alert-banner-info" style={{ marginTop: '1rem', marginBottom: 0 }} aria-live="polite">
            <strong>Batch Complete:</strong> {batchResult.succeededCount}/{batchResult.totalSubmitted} succeeded,{' '}
            {batchResult.highRiskCount} High-risk alert(s) created, {batchResult.failedCount} skipped/errors.
            {(batchResult.errors || []).length > 0 && (
              <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.25rem', fontSize: '0.85rem' }}>
                {batchResult.errors.map((err, i) => (
                  <li key={i}>
                    Row {err.rowIndex} ({err.transactionId}): {err.error}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
