/**
 * Default deterministic rule configuration for FraudShield AI (Version 1).
 * Risk score is the sum of triggered factor weights (max 100), not a probability.
 */
export const DEFAULT_RISK_RULES = Object.freeze({
  version: 'v1.0',
  weights: Object.freeze({
    UNUSUAL_AMOUNT: 25,
    HIGH_FREQUENCY: 20,
    NEW_DEVICE: 20,
    UNUSUAL_LOCATION: 20,
    FAILED_ATTEMPTS: 15,
  }),
  thresholds: Object.freeze({
    amountMultiplier: 3,
    defaultReferenceAmount: 500,
    highFrequencyCount: 5,
    failedAttemptsCount: 3,
  }),
  classification: Object.freeze({
    lowMax: 29,
    mediumMax: 59,
    highMin: 60,
  }),
});
