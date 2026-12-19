import { DEFAULT_RISK_RULES } from './defaultRules.js';

function normalizeLocation(value) {
  return String(value || '').trim().toLowerCase();
}

function mergeRules(customRules = {}) {
  return {
    version: customRules.version || DEFAULT_RISK_RULES.version,
    weights: {
      ...DEFAULT_RISK_RULES.weights,
      ...(customRules.weights || {}),
    },
    thresholds: {
      ...DEFAULT_RISK_RULES.thresholds,
      ...(customRules.thresholds || {}),
    },
    classification: {
      ...DEFAULT_RISK_RULES.classification,
      ...(customRules.classification || {}),
    },
  };
}

/**
 * Classifies a deterministic risk score (0-100) into Low, Medium, or High.
 */
export function classifyRiskScore(score, classification = DEFAULT_RISK_RULES.classification) {
  if (score >= classification.highMin) return 'High';
  if (score > classification.lowMax) return 'Medium';
  return 'Low';
}

/**
 * Deterministic, explainable rule-based risk engine (Version 1).
 *
 * Score is strictly the sum of triggered factor weights (0-100), NOT a probability.
 * Given identical `transaction`, `context`, and `customRules`, output is guaranteed identical.
 *
 * @param {object} transaction - Normalized transaction input from validation.js
 * @param {object} [context] - Optional historical context (knownDeviceIds, previousLocation, customerReferenceAmount)
 * @param {object} [customRules] - Optional overrides for rule weights/thresholds
 * @returns {object} Risk evaluation result with score, level, factor breakdown, and explanation
 */
export function evaluateTransactionRisk(transaction, context = {}, customRules = {}) {
  const rules = mergeRules(customRules);
  const { weights, thresholds, classification } = rules;

  const referenceAmount =
    context.customerReferenceAmount ??
    transaction.customerReferenceAmount ??
    thresholds.defaultReferenceAmount;

  const amountLimit = referenceAmount * thresholds.amountMultiplier;
  const unusualAmountTriggered = transaction.amount > amountLimit;

  const highFrequencyTriggered =
    transaction.transactionVelocity >= thresholds.highFrequencyCount;

  const knownDevices = Array.isArray(context.knownDeviceIds) ? context.knownDeviceIds : null;
  const deviceNotInRegistry = knownDevices !== null && !knownDevices.includes(transaction.deviceId);
  const newDeviceTriggered = transaction.deviceStatus === 'New' || deviceNotInRegistry;

  const previousLocation = context.previousLocation || transaction.previousLocation;
  const locationChanged = Boolean(
    previousLocation && normalizeLocation(previousLocation) !== normalizeLocation(transaction.location)
  );
  const unusualLocationTriggered = transaction.locationStatus === 'Unusual' || locationChanged;

  const failedAttemptsTriggered =
    transaction.failedAttempts >= thresholds.failedAttemptsCount;

  const factorEvaluations = [
    {
      id: 'UNUSUAL_AMOUNT',
      label: 'Unusual Amount',
      triggered: unusualAmountTriggered,
      points: unusualAmountTriggered ? weights.UNUSUAL_AMOUNT : 0,
      maxPoints: weights.UNUSUAL_AMOUNT,
      reason: unusualAmountTriggered
        ? `Transaction amount (${transaction.amount} ${transaction.currency}) exceeds ${thresholds.amountMultiplier}x customer baseline (${referenceAmount} ${transaction.currency}).`
        : `Transaction amount (${transaction.amount} ${transaction.currency}) is within ${thresholds.amountMultiplier}x baseline (${amountLimit} ${transaction.currency}).`,
    },
    {
      id: 'HIGH_FREQUENCY',
      label: 'High Frequency',
      triggered: highFrequencyTriggered,
      points: highFrequencyTriggered ? weights.HIGH_FREQUENCY : 0,
      maxPoints: weights.HIGH_FREQUENCY,
      reason: highFrequencyTriggered
        ? `Recent transaction velocity (${transaction.transactionVelocity}) meets or exceeds threshold (${thresholds.highFrequencyCount}).`
        : `Recent transaction velocity (${transaction.transactionVelocity}) is below threshold (${thresholds.highFrequencyCount}).`,
    },
    {
      id: 'NEW_DEVICE',
      label: 'New Device',
      triggered: newDeviceTriggered,
      points: newDeviceTriggered ? weights.NEW_DEVICE : 0,
      maxPoints: weights.NEW_DEVICE,
      reason: newDeviceTriggered
        ? `Device "${transaction.deviceId}" is flagged as New or absent from customer device registry.`
        : `Device "${transaction.deviceId}" is recognized in customer device registry.`,
    },
    {
      id: 'UNUSUAL_LOCATION',
      label: 'Unusual Location',
      triggered: unusualLocationTriggered,
      points: unusualLocationTriggered ? weights.UNUSUAL_LOCATION : 0,
      maxPoints: weights.UNUSUAL_LOCATION,
      reason: unusualLocationTriggered
        ? previousLocation
          ? `Location "${transaction.location}" deviates from previous known location "${previousLocation}".`
          : `Location "${transaction.location}" is flagged as Unusual.`
        : `Location "${transaction.location}" aligns with expected customer geography.`,
    },
    {
      id: 'FAILED_ATTEMPTS',
      label: 'Failed Attempts',
      triggered: failedAttemptsTriggered,
      points: failedAttemptsTriggered ? weights.FAILED_ATTEMPTS : 0,
      maxPoints: weights.FAILED_ATTEMPTS,
      reason: failedAttemptsTriggered
        ? `Failed attempts (${transaction.failedAttempts}) meets or exceeds threshold (${thresholds.failedAttemptsCount}).`
        : `Failed attempts (${transaction.failedAttempts}) is below threshold (${thresholds.failedAttemptsCount}).`,
    },
  ];

  const triggeredFactors = factorEvaluations.filter((factor) => factor.triggered);
  const riskScore = Math.min(
    100,
    triggeredFactors.reduce((sum, factor) => sum + factor.points, 0)
  );
  const riskLevel = classifyRiskScore(riskScore, classification);

  const recommendedAction =
    riskLevel === 'High'
      ? 'Create investigation alert and escalate to Fraud Analyst.'
      : riskLevel === 'Medium'
        ? 'Flag for analyst review.'
        : 'Log transaction; no immediate review required.';

  const explanation =
    triggeredFactors.length === 0
      ? `Score ${riskScore}/100 (${riskLevel} Risk). No suspicious risk factors triggered. ${recommendedAction}`
      : `Score ${riskScore}/100 (${riskLevel} Risk) driven by ${triggeredFactors.length} factor(s): ${triggeredFactors
          .map((f) => `${f.label} (+${f.points})`)
          .join(', ')}. ${recommendedAction}`;

  return {
    engineVersion: rules.version,
    riskScore,
    riskLevel,
    recommendedAction,
    shouldCreateAlert: riskLevel === 'High',
    riskFactors: triggeredFactors.map(({ id, label, points, maxPoints, reason }) => ({
      id,
      label,
      points,
      maxPoints,
      reason,
    })),
    allFactorChecks: factorEvaluations,
    explanation,
  };
}
