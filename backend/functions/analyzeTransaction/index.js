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

export async function handler(event) {
  const authCheck = requireRole(event, ['Administrator', 'Fraud Analyst']);
  if (!authCheck.ok) return authCheck.response;

  let payload;
  try {
    payload = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON request body.' });
  }

  const validation = validateTransactionInput(payload);
  if (!validation.valid) {
    return jsonResponse(400, { error: 'Validation failed.', details: validation.errors });
  }

  const txn = validation.value;

  try {
    const [context, rulesConfig] = await Promise.all([
      getCustomerContext(txn.customerId),
      getRulesConfig(),
    ]);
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
          notes: `Automated ${evaluation.riskLevel} risk classification (Score ${evaluation.riskScore}/100).`,
          updatedBy: 'FraudShield-RiskEngine',
          updatedAt: createdAt,
        },
      ],
    };

    await saveTransaction(transactionItem);

    let alert = null;
    let notification = { sent: false, skipped: true };

    if (evaluation.shouldCreateAlert) {
      alert = {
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
            notes: 'High-risk alert generated automatically by rule engine.',
            updatedBy: 'FraudShield-RiskEngine',
            updatedAt: createdAt,
          },
        ],
      };

      await saveAlert(alert);
      notification = await sendHighRiskAlertNotification(alert, transactionItem);
    }

    return jsonResponse(201, {
      transaction: transactionItem,
      alert,
      notification,
    });
  } catch (err) {
    if (err instanceof DuplicateTransactionError) {
      return jsonResponse(409, { error: err.message });
    }
    console.error('analyzeTransaction error:', err);
    return jsonResponse(500, { error: 'Internal server error analyzing transaction.' });
  }
}
