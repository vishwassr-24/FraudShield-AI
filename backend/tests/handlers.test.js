import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_DB_PATH = path.resolve(__dirname, '../.local-db.json');

process.env.USE_LOCAL_DB = 'true';
process.env.ALLOW_LOCAL_AUTH = 'true';

const { handler: analyzeTransaction } = await import('../functions/analyzeTransaction/index.js');
const { handler: getFraudAlerts } = await import('../functions/getFraudAlerts/index.js');
const { handler: updateReviewStatus } = await import('../functions/updateReviewStatus/index.js');
const { handler: getRiskSummary } = await import('../functions/getRiskSummary/index.js');

function resetLocalDb() {
  if (fs.existsSync(LOCAL_DB_PATH)) {
    fs.unlinkSync(LOCAL_DB_PATH);
  }
}

const authHeaders = {
  authorization: 'Bearer demo-token',
  'x-demo-role': 'Fraud Analyst',
  'x-demo-user': 'analyst@fraudshield.demo',
};

test('Auth rejects unauthenticated requests with 401', async () => {
  resetLocalDb();
  const res = await analyzeTransaction({ headers: {}, body: JSON.stringify({}) });
  assert.equal(res.statusCode, 401);
});

test('Invalid transaction input is rejected with 400', async () => {
  resetLocalDb();
  const res = await analyzeTransaction({
    headers: authHeaders,
    body: JSON.stringify({ transactionId: '', amount: -10 }),
  });
  assert.equal(res.statusCode, 400);
});

test('High-risk transaction persists, creates alert, handles duplicate ID, and updates status', async () => {
  resetLocalDb();
  const highRiskPayload = {
    transactionId: 'TXN-TEST-9001',
    customerId: 'CUST-TEST-1',
    amount: 5000,
    currency: 'USD',
    timestamp: '2026-12-18T10:00:00.000Z',
    deviceId: 'DEV-NEW-9',
    deviceStatus: 'New',
    location: 'Frankfurt, DE',
    locationStatus: 'Unusual',
    recentTransactionCount: 8,
    failedAttempts: 4,
    customerReferenceAmount: 500,
  };

  // Even with broken SNS ARN, analysis succeeds without failing
  process.env.SNS_TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:nonexistent';

  const createRes = await analyzeTransaction({
    headers: authHeaders,
    body: JSON.stringify(highRiskPayload),
  });
  assert.equal(createRes.statusCode, 201);
  const created = JSON.parse(createRes.body);
  assert.equal(created.transaction.riskScore, 100);
  assert.equal(created.transaction.riskLevel, 'High');
  assert.equal(created.alert.alertId, 'ALT-TXN-TEST-9001');
  assert.equal(created.notification.sent, false);

  // Duplicate transaction ID returns 409 Conflict
  const dupRes = await analyzeTransaction({
    headers: authHeaders,
    body: JSON.stringify(highRiskPayload),
  });
  assert.equal(dupRes.statusCode, 409);

  // Alert list contains generated alert
  const alertsRes = await getFraudAlerts({ headers: authHeaders });
  assert.equal(alertsRes.statusCode, 200);
  const alertsBody = JSON.parse(alertsRes.body);
  assert.equal(alertsBody.count, 1);

  // Status update appends audit trail
  const updateRes = await updateReviewStatus({
    headers: authHeaders,
    pathParameters: { id: 'ALT-TXN-TEST-9001' },
    body: JSON.stringify({ status: 'Confirmed Fraud', notes: 'Verified suspicious pattern.' }),
  });
  assert.equal(updateRes.statusCode, 200);
  const updated = JSON.parse(updateRes.body);
  assert.equal(updated.alert.status, 'Confirmed Fraud');
  assert.equal(updated.alert.auditTrail.length, 2);

  // Dashboard reflects persisted stats
  const summaryRes = await getRiskSummary({ headers: authHeaders });
  assert.equal(summaryRes.statusCode, 200);
  const summaryBody = JSON.parse(summaryRes.body);
  assert.equal(summaryBody.summary.totalTransactions, 1);
  assert.equal(summaryBody.summary.highRiskTransactions, 1);
  assert.equal(summaryBody.summary.pendingInvestigations, 0);

  delete process.env.SNS_TOPIC_ARN;
  resetLocalDb();
});
