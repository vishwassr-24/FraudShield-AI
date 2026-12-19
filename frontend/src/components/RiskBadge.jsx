import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';

export function RiskBadge({ level, score }) {
  const normalized = level === 'High' ? 'high' : level === 'Medium' ? 'medium' : 'low';
  const Icon = normalized === 'high' ? ShieldAlert : normalized === 'medium' ? AlertTriangle : CheckCircle2;

  return (
    <span className={`badge badge-${normalized}`}>
      <Icon size={14} aria-hidden="true" />
      <span>{level}</span>
      {score !== undefined && <span>({score}/100)</span>}
    </span>
  );
}
