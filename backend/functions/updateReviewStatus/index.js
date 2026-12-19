import { NotFoundError, updateAlertAndTransactionStatus } from '../../shared/database.js';
import { jsonResponse, requireRole } from '../../shared/http.js';
import { validateReviewStatusUpdate } from '../../shared/validation.js';

export async function handler(event) {
  const authCheck = requireRole(event, ['Administrator', 'Fraud Analyst']);
  if (!authCheck.ok) return authCheck.response;

  const alertId = event?.pathParameters?.id;
  if (!alertId) {
    return jsonResponse(400, { error: 'Alert ID path parameter is required.' });
  }

  let payload;
  try {
    payload = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON request body.' });
  }

  const validation = validateReviewStatusUpdate(payload);
  if (!validation.valid) {
    return jsonResponse(400, { error: 'Validation failed.', details: validation.errors });
  }

  try {
    const updatedAlert = await updateAlertAndTransactionStatus({
      alertId,
      status: validation.value.status,
      notes: validation.value.notes,
      updatedBy: authCheck.auth.email,
    });

    return jsonResponse(200, { alert: updatedAlert });
  } catch (err) {
    if (err instanceof NotFoundError) {
      return jsonResponse(404, { error: err.message });
    }
    console.error('updateReviewStatus error:', err);
    return jsonResponse(500, { error: 'Failed to update review status.' });
  }
}
