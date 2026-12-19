import { evaluateTransactionRisk } from '../../shared/riskEngine.js';
import { validateTransactionInput } from '../../shared/validation.js';
import {
  DuplicateTransactionError,
  getCustomerContext,
  getRulesConfig,
  saveAlert,
  saveTransaction,
} from '../../shared/database.js';
import { sendHighRiskAlertNotification } from '../../shared/notifications.js';
import { jsonResponse, requireRole } from '../../shared/http.js';

function parseCsvRecords(csvText) {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return [];
  }

  const headers = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const values = line.split(',').map((v) => v.trim());
    const obj = {};
    headers.forEach((header, idx) => {
      obj[header] = values[idx] ?? '';
    });
    return obj;
  });
}

export async function handler(event) {
  const authCheck = requireRole(event, ['Administrator', 'Fraud Analyst']);
  if (!authCheck.ok) return authCheck.response;

  let payload;
  try {
    payload = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON request body.' });
  }

  const rows = Array.isArray(payload?.transactions)
    ? payload.transactions
    : typeof payload?.csv === 'string'
      ? parseCsvRecords(payload.csv)
      : null;

  if (!rows || rows.length === 0) {
    return jsonResponse(400, {
      error: 'Provide a non-empty "transactions" array or "csv" string of synthetic transactions.',
    });
  }

  if (rows.length > 200) {
    return jsonResponse(400, { error: 'Batch limit exceeded (max 200 synthetic rows per batch).' });
  }

  const rulesConfig = await getRulesConfig();
  const processed = [];
  const errors = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const validation = validateTransactionInput(row);
    if (!validation.valid) {
      errors.push({
        rowIndex: i + 1,
        transactionId: row?.transactionId || 'UNKNOWN',
        error: validation.errors.join(' '),
      });
      continue;
    }

    const txn = validation.value;
    try {
      const context = await getCustomerContext(txn.customerId);
      const evaluation = evaluateTransactionRisk(txn, context, rulesConfig);
      const createdAt = new Date().toISOString();
      const status =
        evaluation.riskLevel === 'High'
          ? 'Pending'
          : evaluation.riskLevel === 'Medium'
            ? 'Under Review'
            : 'Resolved';

      const transactionItem = {
        ...txn,
        riskScore: evaluation.riskScore,
        riskLevel: evaluation.riskLevel,
        riskFactors: evaluation.riskFactors,
        allFactorChecks: evaluation.allFactorChecks,
        explanation: evaluation.explanation,
        recommendedAction: evaluation.recommendedAction,
        engineVersion: evaluation.engineVersion,
        status,
        analyzedBy: authCheck.auth.email,
        createdAt,
        updatedAt: createdAt,
        auditTrail: [
          {
            status,
            notes: `Batch evaluation (${evaluation.riskLevel} Risk, Score ${evaluation.riskScore}/100).`,
            updatedBy: 'FraudShield-BatchEngine',
            updatedAt: createdAt,
          },
        ],
      };

      await saveTransaction(transactionItem);

      let alertCreated = false;
      if (evaluation.shouldCreateAlert) {
        const alert = {
          alertId: `ALT-${txn.transactionId}`,
          transactionId: txn.transactionId,
          customerId: txn.customerId,
          amount: txn.amount,
          currency: txn.currency,
          riskScore: evaluation.riskScore,
          severity: 'High',
          status: 'Pending',
          summary: evaluation.explanation,
          riskFactors: evaluation.riskFactors,
          createdAt,
          updatedAt: createdAt,
          auditTrail: [
            {
              status: 'Pending',
              notes: 'High-risk alert generated automatically during batch analysis.',
              updatedBy: 'FraudShield-BatchEngine',
              updatedAt: createdAt,
            },
          ],
        };
        await saveAlert(alert);
        await sendHighRiskAlertNotification(alert, transactionItem);
        alertCreated = true;
      }

      processed.push({
        transactionId: txn.transactionId,
        riskScore: evaluation.riskScore,
        riskLevel: evaluation.riskLevel,
        alertCreated,
      });
    } catch (err) {
      errors.push({
        rowIndex: i + 1,
        transactionId: txn.transactionId,
        error: err instanceof DuplicateTransactionError ? err.message : 'Storage failure.',
      });
    }
  }

  return jsonResponse(200, {
    totalSubmitted: rows.length,
    succeededCount: processed.length,
    failedCount: errors.length,
    highRiskCount: processed.filter((p) => p.riskLevel === 'High').length,
    processed,
    errors,
  });
}
