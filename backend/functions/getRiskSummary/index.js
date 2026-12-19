import { listAlerts, listTransactions } from '../../shared/database.js';
import { jsonResponse, requireRole } from '../../shared/http.js';

export async function handler(event) {
  const authCheck = requireRole(event, ['Administrator', 'Fraud Analyst']);
  if (!authCheck.ok) return authCheck.response;

  try {
    const [transactions, alerts] = await Promise.all([
      listTransactions(),
      listAlerts(),
    ]);

    const totalTransactions = transactions.length;
    const suspiciousTransactions = transactions.filter(
      (t) => t.riskLevel === 'Medium' || t.riskLevel === 'High'
    ).length;
    const highRiskTransactions = transactions.filter((t) => Number(t.riskScore) >= 60).length;
    const pendingInvestigations = alerts.filter(
      (a) => a.status === 'Pending' || a.status === 'Under Review' || a.status === 'Escalated'
    ).length;

    const riskDistribution = [
      {
        name: 'Low',
        value: transactions.filter((t) => t.riskLevel === 'Low').length,
      },
      {
        name: 'Medium',
        value: transactions.filter((t) => t.riskLevel === 'Medium').length,
      },
      {
        name: 'High',
        value: transactions.filter((t) => t.riskLevel === 'High').length,
      },
    ];

    // Group transaction volume by YYYY-MM-DD for dashboard trend chart
    const byDate = new Map();
    for (const txn of transactions) {
      const dateKey = String(txn.timestamp || txn.createdAt || '').slice(0, 10) || 'Unknown';
      const entry = byDate.get(dateKey) || { date: dateKey, total: 0, suspicious: 0 };
      entry.total += 1;
      if (txn.riskLevel !== 'Low') entry.suspicious += 1;
      byDate.set(dateKey, entry);
    }

    const volumeOverTime = Array.from(byDate.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    const recentHighRiskTransactions = transactions
      .filter((t) => t.riskLevel === 'High' || t.riskLevel === 'Medium')
      .slice(0, 6);

    const recentAlerts = alerts.slice(0, 6);

    return jsonResponse(200, {
      summary: {
        totalTransactions,
        suspiciousTransactions,
        highRiskTransactions,
        pendingInvestigations,
      },
      riskDistribution,
      volumeOverTime,
      recentHighRiskTransactions,
      recentAlerts,
    });
  } catch (err) {
    console.error('getRiskSummary error:', err);
    return jsonResponse(500, { error: 'Failed to generate dashboard risk summary.' });
  }
}
