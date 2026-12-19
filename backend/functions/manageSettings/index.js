import { DEFAULT_RISK_RULES } from '../../shared/defaultRules.js';
import { getRulesConfig, saveRulesConfig } from '../../shared/database.js';
import { jsonResponse, requireRole } from '../../shared/http.js';

function validateRulesPayload(body) {
  const errors = [];
  const weights = body?.weights || {};
  const thresholds = body?.thresholds || {};
  const classification = body?.classification || {};

  const weightKeys = [
    'UNUSUAL_AMOUNT',
    'HIGH_FREQUENCY',
    'NEW_DEVICE',
    'UNUSUAL_LOCATION',
    'FAILED_ATTEMPTS',
  ];

  const normalizedWeights = {};
  let totalWeight = 0;
  for (const key of weightKeys) {
    const val = Number(weights[key]);
    if (!Number.isInteger(val) || val < 0 || val > 100) {
      errors.push(`weights.${key} must be an integer between 0 and 100.`);
    } else {
      normalizedWeights[key] = val;
      totalWeight += val;
    }
  }

  if (errors.length === 0 && totalWeight !== 100) {
    errors.push(`Sum of all 5 factor weights must equal 100 (currently ${totalWeight}).`);
  }

  const amountMultiplier = Number(thresholds.amountMultiplier);
  const defaultReferenceAmount = Number(thresholds.defaultReferenceAmount);
  const highFrequencyCount = Number(thresholds.highFrequencyCount);
  const failedAttemptsCount = Number(thresholds.failedAttemptsCount);

  if (!Number.isFinite(amountMultiplier) || amountMultiplier <= 1 || amountMultiplier > 50) {
    errors.push('thresholds.amountMultiplier must be > 1 and <= 50.');
  }
  if (!Number.isFinite(defaultReferenceAmount) || defaultReferenceAmount <= 0) {
    errors.push('thresholds.defaultReferenceAmount must be > 0.');
  }
  if (!Number.isInteger(highFrequencyCount) || highFrequencyCount < 1) {
    errors.push('thresholds.highFrequencyCount must be an integer >= 1.');
  }
  if (!Number.isInteger(failedAttemptsCount) || failedAttemptsCount < 1) {
    errors.push('thresholds.failedAttemptsCount must be an integer >= 1.');
  }

  const lowMax = Number(classification.lowMax ?? DEFAULT_RISK_RULES.classification.lowMax);
  const mediumMax = Number(classification.mediumMax ?? DEFAULT_RISK_RULES.classification.mediumMax);
  const highMin = Number(classification.highMin ?? DEFAULT_RISK_RULES.classification.highMin);

  if (lowMax < 0 || lowMax >= mediumMax || mediumMax >= highMin || highMin > 100) {
    errors.push('Classification thresholds must satisfy 0 <= lowMax < mediumMax < highMin <= 100.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    value: {
      version: `v1.custom-${new Date().toISOString().slice(0, 10)}`,
      weights: normalizedWeights,
      thresholds: {
        amountMultiplier,
        defaultReferenceAmount,
        highFrequencyCount,
        failedAttemptsCount,
      },
      classification: { lowMax, mediumMax, highMin },
    },
  };
}

export async function handler(event) {
  const method = event?.requestContext?.http?.method || event?.httpMethod || 'GET';

  if (method === 'GET') {
    const authCheck = requireRole(event, ['Administrator', 'Fraud Analyst']);
    if (!authCheck.ok) return authCheck.response;
    const rules = await getRulesConfig();
    return jsonResponse(200, { rules });
  }

  if (method === 'PUT') {
    // Backend RBAC enforcement: only Administrators can modify risk scoring thresholds.
    const authCheck = requireRole(event, ['Administrator']);
    if (!authCheck.ok) return authCheck.response;

    let payload;
    try {
      payload = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;
    } catch {
      return jsonResponse(400, { error: 'Invalid JSON request body.' });
    }

    const validation = validateRulesPayload(payload);
    if (!validation.valid) {
      return jsonResponse(400, { error: 'Invalid rule configuration.', details: validation.errors });
    }

    const saved = await saveRulesConfig(validation.value, authCheck.auth.email);
    return jsonResponse(200, saved);
  }

  return jsonResponse(405, { error: `Method ${method} not allowed.` });
}
