import { useEffect, useState } from 'react';
import { ShieldAlert, Smartphone } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchDevices } from '../services/api.js';
import { RiskBadge } from '../components/RiskBadge.jsx';

export function DeviceIntelligencePage() {
  const { session } = useAuth();
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchDevices(session)
      .then((res) => {
        if (active) setDevices(res.devices || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load device intelligence.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const untrustedCount = devices.filter((d) => !d.trusted).length;
  const sharedCount = devices.filter((d) => d.sharedAcrossCustomers).length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 id="main-heading" tabIndex={-1}>
            Device Intelligence
          </h1>
          <p className="page-subtitle">
            Device trust registry, customer associations, and cross-account sharing signals.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert-banner alert-banner-error" role="alert">
          {error}
        </div>
      )}

      <section className="kpi-grid" aria-label="Device summary">
        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Registered Devices</span>
            <Smartphone size={18} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          </div>
          <div className="kpi-value">{devices.length}</div>
        </article>
        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Untrusted / New Devices</span>
            <ShieldAlert size={18} style={{ color: 'var(--risk-medium)' }} aria-hidden="true" />
          </div>
          <div className="kpi-value">{untrustedCount}</div>
        </article>
        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Shared Across Customers</span>
            <ShieldAlert size={18} style={{ color: 'var(--risk-high)' }} aria-hidden="true" />
          </div>
          <div className="kpi-value">{sharedCount}</div>
        </article>
      </section>

      <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="devices-caption">
        <table className="data-table">
          <caption id="devices-caption">Device Registry & Risk Telemetry</caption>
          <thead>
            <tr>
              <th scope="col">Device ID</th>
              <th scope="col">Trust Status</th>
              <th scope="col">Customers</th>
              <th scope="col">Transactions</th>
              <th scope="col">Peak Risk</th>
              <th scope="col">Last Location</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="hint">Loading devices...</td>
              </tr>
            ) : devices.length === 0 ? (
              <tr>
                <td colSpan={6} className="hint">No devices recorded yet.</td>
              </tr>
            ) : (
              devices.map((dev) => {
                const peakLevel =
                  dev.maxRiskScore >= 60 ? 'High' : dev.maxRiskScore >= 30 ? 'Medium' : 'Low';
                return (
                  <tr key={dev.deviceId}>
                    <td>
                      <strong>{dev.deviceId}</strong>
                      <div className="hint">
                        Last seen {dev.lastSeenAt ? new Date(dev.lastSeenAt).toLocaleString() : 'N/A'}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${dev.trusted ? 'badge-low' : 'badge-medium'}`}>
                        {dev.trusted ? 'Known / Trusted' : 'New / Untrusted'}
                      </span>
                      {dev.sharedAcrossCustomers && (
                        <span className="badge badge-high" style={{ marginLeft: '0.4rem' }}>
                          Shared Device
                        </span>
                      )}
                    </td>
                    <td>{(dev.associatedCustomers || []).join(', ')}</td>
                    <td>
                      {dev.totalTransactions} ({dev.highRiskCount} high-risk)
                    </td>
                    <td>
                      <RiskBadge level={peakLevel} score={dev.maxRiskScore} />
                    </td>
                    <td>{dev.lastLocation || 'Unknown'}</td>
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
