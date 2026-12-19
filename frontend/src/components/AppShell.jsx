import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  FileText,
  FolderSearch,
  Globe2,
  LayoutDashboard,
  ListFilter,
  LogOut,
  Settings,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const CORE_LINKS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/analyze', label: 'Transaction Analysis', icon: Activity },
  { to: '/transactions', label: 'Transactions', icon: ListFilter },
  { to: '/alerts', label: 'Fraud Alerts', icon: Bell },
];

const INTEL_LINKS = [
  { to: '/devices', label: 'Device Intelligence', icon: Smartphone },
  { to: '/locations', label: 'Location Intelligence', icon: Globe2 },
  { to: '/investigations', label: 'Investigation Center', icon: FolderSearch },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings, adminOnly: true },
];

export function AppShell() {
  const { session, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="app-layout">
      <a href="#main-heading" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <aside className="sidebar">
        <div className="brand-block">
          <div className="brand-logo" aria-hidden="true">
            <ShieldCheck size={20} />
          </div>
          <div>
            <span className="brand-name">FraudShield AI</span>
            <span className="brand-sub">Transaction Monitoring</span>
          </div>
        </div>

        <nav aria-label="Primary application navigation">
          <p className="nav-section-label">Monitoring Core</p>
          <ul className="nav-list">
            {CORE_LINKS.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to} className="nav-link">
                  <span className="nav-link-inner">
                    <Icon size={17} aria-hidden="true" />
                    <span>{label}</span>
                  </span>
                </NavLink>
              </li>
            ))}
          </ul>

          <p className="nav-section-label">Intelligence & Admin</p>
          <ul className="nav-list">
            {INTEL_LINKS.filter((item) => !item.adminOnly || isAdmin).map(
              ({ to, label, icon: Icon }) => (
                <li key={to}>
                  <NavLink to={to} className="nav-link">
                    <span className="nav-link-inner">
                      <Icon size={17} aria-hidden="true" />
                      <span>{label}</span>
                    </span>
                  </NavLink>
                </li>
              )
            )}
          </ul>
        </nav>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div>
            <span className="badge badge-neutral">
              Synthetic Data Only • {session?.authProvider || 'Session'}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <span className="hint" style={{ color: 'var(--text-secondary)' }}>
              {session?.email} • <strong>{session?.role}</strong>
            </span>
            <button type="button" className="btn btn-ghost" onClick={handleLogout}>
              <LogOut size={16} aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </header>

        <main className="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
