import {
  createInvestigation,
  getTransactionById,
  listInvestigations,
  NotFoundError,
  updateInvestigation,
} from '../../shared/database.js';
import { jsonResponse, requireRole } from '../../shared/http.js';

const ALLOWED_CASE_STATUSES = new Set([
  'Open',
  'In Progress',
  'Escalated',
  'Closed - Confirmed Fraud',
  'Closed - False Positive',
]);

export async function handler(event) {
  const authCheck = requireRole(event, ['Administrator', 'Fraud Analyst']);
  if (!authCheck.ok) return authCheck.response;

  const method = event?.requestContext?.http?.method || event?.httpMethod || 'GET';
  const id = event?.pathParameters?.id;

  try {
    if (method === 'GET') {
      const status = event?.queryStringParameters?.status;
      const investigations = await listInvestigations({ status });
      return jsonResponse(200, { count: investigations.length, investigations });
    }

    let payload;
    try {
      payload = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;
    } catch {
      return jsonResponse(400, { error: 'Invalid JSON request body.' });
    }

    if (method === 'POST') {
      const transactionId = typeof payload?.transactionId === 'string' ? payload.transactionId.trim() : '';
      if (!transactionId) {
        return jsonResponse(400, { error: 'transactionId is required to open an investigation.' });
      }

      const txn = await getTransactionById(transactionId);
      if (!txn) {
        return jsonResponse(404, { error: `Transaction "${transactionId}" not found.` });
      }

      const now = new Date().toISOString();
      const note = typeof payload?.note === 'string' ? payload.note.trim() : '';
      const assignedTo = typeof payload?.assignedTo === 'string' && payload.assignedTo.trim()
        ? payload.assignedTo.trim()
        : authCheck.auth.email;

      const record = {
        investigationId: `INV-${Date.now()}`,
        transactionId: txn.transactionId,
        alertId: `ALT-${txn.transactionId}`,
        customerId: txn.customerId,
        status: 'Open',
        priority: txn.riskLevel === 'High' ? 'High' : 'Medium',
        assignedTo,
        summary: txn.explanation,
        notes: note ? [{ text: note, author: authCheck.auth.email, createdAt: now }] : [],
        createdAt: now,
        updatedAt: now,
        auditTrail: [
          {
            status: 'Open',
            assignedTo,
            note: note || 'Investigation opened manually.',
            updatedBy: authCheck.auth.email,
            updatedAt: now,
          },
        ],
      };

      await createInvestigation(record);
      return jsonResponse(201, { investigation: record });
    }

    if (method === 'PATCH') {
      if (!id) {
        return jsonResponse(400, { error: 'Investigation ID path parameter is required.' });
      }

      const status = payload?.status ? String(payload.status).trim() : undefined;
      if (status && !ALLOWED_CASE_STATUSES.has(status)) {
        return jsonResponse(400, {
          error: `status must be one of: ${Array.from(ALLOWED_CASE_STATUSES).join(', ')}.`,
        });
      }

      const note = typeof payload?.note === 'string' ? payload.note.trim() : '';
      const assignedTo = typeof payload?.assignedTo === 'string' ? payload.assignedTo.trim() : undefined;

      const updated = await updateInvestigation({
        investigationId: id,
        status,
        assignedTo,
        note,
        updatedBy: authCheck.auth.email,
      });

      return jsonResponse(200, { investigation: updated });
    }

    return jsonResponse(405, { error: `Method ${method} not allowed.` });
  } catch (err) {
    if (err instanceof NotFoundError) {
      return jsonResponse(404, { error: err.message });
    }
    console.error('investigations handler error:', err);
    return jsonResponse(500, { error: 'Failed to process investigation request.' });
  }
}
