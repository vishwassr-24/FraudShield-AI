import { listAlerts } from '../../shared/database.js';
import { jsonResponse, requireRole } from '../../shared/http.js';

export async function handler(event) {
  const authCheck = requireRole(event, ['Administrator', 'Fraud Analyst']);
  if (!authCheck.ok) return authCheck.response;

  try {
    const qs = event?.queryStringParameters || {};
    const alerts = await listAlerts({
      status: qs.status,
      severity: qs.severity,
    });

    return jsonResponse(200, {
      count: alerts.length,
      alerts,
    });
  } catch (err) {
    console.error('getFraudAlerts error:', err);
    return jsonResponse(500, { error: 'Failed to retrieve fraud alerts.' });
  }
}
