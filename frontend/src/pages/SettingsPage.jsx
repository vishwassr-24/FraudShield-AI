import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchRulesConfig, updateRulesConfig } from '../services/api.js';

export function SettingsPage() {
  const { session } = useAuth();
  const [rules, setRules] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    fetchRulesConfig(session)
      .then((res) => setRules(res.rules))
      .catch((err) => setError(err.message || 'Failed to load rule settings.'))
      .finally(() => setLoading(false));
  }, []);

  const updateWeight = (key, value) => {
    setRules((prev) => ({
      ...prev,
      weights: { ...prev.weights, [key]: Number(value) },
    }));
  };

  const updateThreshold = (key, value) => {
    setRules((prev) => ({
      ...prev,
      thresholds: { ...prev.thresholds, [key]: Number(value) },
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedMsg('');
    try {
      const res = await updateRulesConfig(session, rules);
      setRules(res.rules);
      setSavedMsg(`Rule configuration saved (${res.rules.version}). New transactions will use these weights immediately.`);
    } catch (err) {
      setError(err.message || 'Failed to save rule configuration.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p className="hint">Loading rule configuration...</p>;
  }

  const totalWeight = rules
    ? Object.values(rules.weights).reduce((sum, val) => sum + Number(val || 0), 0)
    : 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 id="main-heading" tabIndex={-1}>
            Administrator Settings & Rule Thresholds
          </h1>
          <p className="page-subtitle">
            Configure deterministic factor weights (must total 100) and detection thresholds.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert-banner alert-banner-error" role="alert">
          {error}
        </div>
      )}
      {savedMsg && (
        <div className="alert-banner alert-banner-info" role="status">
          {savedMsg}
        </div>
      )}

      {rules && (
        <form onSubmit={handleSave} style={{ display: 'grid', gap: '1.25rem' }}>
          <section className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h2 className="card-title" style={{ margin: 0 }}>Factor Weights</h2>
              <span className={`badge ${totalWeight === 100 ? 'badge-low' : 'badge-high'}`}>
                Total: {totalWeight} / 100 pts
              </span>
            </div>
            <div className="form-grid">
              {Object.entries(rules.weights).map(([key, val]) => (
                <div key={key} className="field">
                  <label htmlFor={`weight-${key}`}>{key}</label>
                  <input
                    id={`weight-${key}`}
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    className="input"
                    value={val}
                    onChange={(e) => updateWeight(key, e.target.value)}
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <h2 className="card-title">Detection Thresholds</h2>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="thresh-mult">Amount Multiplier (× Baseline)</label>
                <input
                  id="thresh-mult"
                  type="number"
                  step="0.5"
                  min="1.5"
                  className="input"
                  value={rules.thresholds.amountMultiplier}
                  onChange={(e) => updateThreshold('amountMultiplier', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="thresh-ref">Default Reference Amount (USD)</label>
                <input
                  id="thresh-ref"
                  type="number"
                  step="50"
                  min="1"
                  className="input"
                  value={rules.thresholds.defaultReferenceAmount}
                  onChange={(e) => updateThreshold('defaultReferenceAmount', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="thresh-freq">High Frequency Count Threshold</label>
                <input
                  id="thresh-freq"
                  type="number"
                  step="1"
                  min="1"
                  className="input"
                  value={rules.thresholds.highFrequencyCount}
                  onChange={(e) => updateThreshold('highFrequencyCount', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="thresh-fail">Failed Attempts Threshold</label>
                <input
                  id="thresh-fail"
                  type="number"
                  step="1"
                  min="1"
                  className="input"
                  value={rules.thresholds.failedAttemptsCount}
                  onChange={(e) => updateThreshold('failedAttemptsCount', e.target.value)}
                />
              </div>
            </div>
          </section>

          <div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={16} aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Rule Configuration'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
