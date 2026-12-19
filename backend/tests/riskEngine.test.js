import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateTransactionRisk, classifyRiskScore } from '../shared/riskEngine.js';
import { validateTransactionInput } from '../shared/validation.js';

const baseTransaction = {
  transactionId: 'TXN-1001',
  customerId: 'CUST-001',
  amount: 250,
  currency: 'USD',
  timestamp: '2026-12-18T10:00:00.000Z',
  deviceId: 'DEV-KNOWN-1',
  deviceStatus: 'Known',
  location: 'New York, US',
  locationStatus: 'Normal',
  transactionVelocity: 1,
  failedAttempts: 0,
  customerReferenceAmount: 500,
};

test('Normal transaction evaluates to 0 points / Low risk', () => {
  const result = evaluateTransactionRisk(baseTransaction);
  assert.equal(result.riskScore, 0);
  assert.equal(result.riskLevel, 'Low');
  assert.equal(result.shouldCreateAlert, false);
  assert.equal(result.riskFactors.length, 0);
});

test('Unusual amount adds exactly 25 points', () => {
  const result = evaluateTransactionRisk({ ...baseTransaction, amount: 2000 });
  assert.equal(result.riskScore, 25);
  assert.equal(result.riskLevel, 'Low');
  assert.deepEqual(result.riskFactors.map((f) => f.id), ['UNUSUAL_AMOUNT']);
});

test('High frequency adds exactly 20 points', () => {
  const result = evaluateTransactionRisk({ ...baseTransaction, transactionVelocity: 5 });
  assert.equal(result.riskScore, 20);
  assert.deepEqual(result.riskFactors.map((f) => f.id), ['HIGH_FREQUENCY']);
});

test('New device adds exactly 20 points (via status or registry mismatch)', () => {
  const byStatus = evaluateTransactionRisk({ ...baseTransaction, deviceStatus: 'New' });
  assert.equal(byStatus.riskScore, 20);
  assert.deepEqual(byStatus.riskFactors.map((f) => f.id), ['NEW_DEVICE']);

  const byContext = evaluateTransactionRisk(baseTransaction, { knownDeviceIds: ['DEV-OTHER'] });
  assert.equal(byContext.riskScore, 20);
  assert.deepEqual(byContext.riskFactors.map((f) => f.id), ['NEW_DEVICE']);
});

test('Unusual location adds exactly 20 points (via status or previousLocation change)', () => {
  const byStatus = evaluateTransactionRisk({ ...baseTransaction, locationStatus: 'Unusual' });
  assert.equal(byStatus.riskScore, 20);
  assert.deepEqual(byStatus.riskFactors.map((f) => f.id), ['UNUSUAL_LOCATION']);

  const byContext = evaluateTransactionRisk(baseTransaction, { previousLocation: 'London, UK' });
  assert.equal(byContext.riskScore, 20);
  assert.deepEqual(byContext.riskFactors.map((f) => f.id), ['UNUSUAL_LOCATION']);
});

test('Failed attempts adds exactly 15 points', () => {
  const result = evaluateTransactionRisk({ ...baseTransaction, failedAttempts: 3 });
  assert.equal(result.riskScore, 15);
  assert.deepEqual(result.riskFactors.map((f) => f.id), ['FAILED_ATTEMPTS']);
});

test('All five factors triggered yields 100 points and High risk alert', () => {
  const result = evaluateTransactionRisk({
    ...baseTransaction,
    amount: 5000,
    transactionVelocity: 9,
    deviceStatus: 'New',
    locationStatus: 'Unusual',
    failedAttempts: 4,
  });
  assert.equal(result.riskScore, 100);
  assert.equal(result.riskLevel, 'High');
  assert.equal(result.shouldCreateAlert, true);
  assert.equal(result.riskFactors.length, 5);
});

test('Classification boundaries match 0-29 Low, 30-59 Medium, 60-100 High', () => {
  assert.equal(classifyRiskScore(0), 'Low');
  assert.equal(classifyRiskScore(29), 'Low');
  assert.equal(classifyRiskScore(30), 'Medium');
  assert.equal(classifyRiskScore(59), 'Medium');
  assert.equal(classifyRiskScore(60), 'High');
  assert.equal(classifyRiskScore(100), 'High');
});

test('Risk engine is strictly deterministic for identical inputs', () => {
  const input = { ...baseTransaction, amount: 3000, failedAttempts: 3 };
  const first = evaluateTransactionRisk(input);
  const second = evaluateTransactionRisk(input);
  assert.deepEqual(first, second);
});

test('Validation rejects negative amounts, missing IDs, and sensitive PCI/PII fields', () => {
  const invalid = validateTransactionInput({
    transactionId: '',
    customerId: 'CUST-1',
    amount: -50,
    currency: 'USD',
    timestamp: 'not-a-date',
    deviceId: 'DEV-1',
    deviceStatus: 'Known',
    location: 'NY',
    transactionVelocity: 1,
    failedAttempts: 0,
    cardNumber: '4111',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.some((e) => e.includes('forbidden')));
  assert.ok(invalid.errors.some((e) => e.includes('amount')));
  assert.ok(invalid.errors.some((e) => e.includes('transactionId')));
});
