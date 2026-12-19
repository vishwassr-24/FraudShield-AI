import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_DB_PATH = path.resolve(__dirname, '../.local-db.json');

process.env.USE_LOCAL_DB = 'true';
process.env.ALLOW_LOCAL_AUTH = 'true';
delete process.env.BEDROCK_ENABLED;

const { handler: analyzeTransaction } = await import('../functions/analyzeTransaction/index.js');
const { handler: batchAnalyze } = await import('../functions/batchAnalyze/index.js');
const { handler: getDevices } = await import('../functions/getDevices/index.js');
const { handler: investigations } = await import('../functions/investigations/index.js');
const { handler: manageSettings } = await import('../functions/manageSettings/index.js');
const { handler: generateExplanation, buildExplanationPrompt } = await import(
  '../functions/generateExplanation/index.js'
);

function resetLocalDb() {
  if (fs.existsSync(LOCAL_DB_PATH)) {
    fs.unlinkSync(LOCAL_DB_PATH);
  }
}

const analystHeaders = {
  authorization: 'Bearer demo-token',
  'x-demo-role': 'Fraud Analyst',
  'x-demo-user': 'analyst@fraudshield.demo',
};

const adminHeaders = {
  authorization: 'Bearer demo-token',
  'x-demo-role': 'Administrator',
  'x-demo-user': 'admin@fraudshield.demo',
};

test('RBAC rejects Fraud Analyst on PUT /settings/rules (403) and allows Administrator (200)', async () => {
  resetLocalDb();
  const payload = {
    weights: {
      UNUSUAL_AMOUNT: 30,
      HIGH_FREQUENCY: 20,
      NEW_DEVICE: 20,
      UNUSUAL_LOCATION: 15,
      FAILED_ATTEMPTS: 15,
    },
    thresholds: {
      amountMultiplier: 2,
      defaultReferenceAmount: 500,
      highFrequencyCount: 4,
      failedAttemptsCount: 2,
    },
    classification: { lowMax: 29, mediumMax: 59, highMin: 60 },
  };

  const analystRes = await manageSettings({
    httpMethod: 'PUT',
    headers: analystHeaders,
    body: JSON.stringify(payload),
  });
  assert.equal(analystRes.statusCode, 403);

  const adminRes = await manageSettings({
    httpMethod: 'PUT',
    headers: adminHeaders,
    body: JSON.stringify(payload),
  });
  assert.equal(adminRes.statusCode, 200);

  // Verify updated rules take effect in analyzeTransaction (amount 1200 > 2*500 triggers 30 pts)
  const evalRes = await analyzeTransaction({
    headers: analystHeaders,
    body: JSON.stringify({
      transactionId: 'TXN-RULE-1',
      customerId: 'CUST-RULE-1',
      amount: 1200,
      currency: 'USD',
      timestamp: '2026-12-18T11:00:00.000Z',
      deviceId: 'DEV-R1',
      deviceStatus: 'Known',
      location: 'Boston, US',
      locationStatus: 'Normal',
      recentTransactionCount: 1,
      failedAttempts: 0,
    }),
  });
  assert.equal(evalRes.statusCode, 201);
  const evalBody = JSON.parse(evalRes.body);
  assert.equal(evalBody.transaction.riskScore, 30);
  assert.equal(evalBody.transaction.riskLevel, 'Medium');
  resetLocalDb();
});

test('Batch CSV analysis handles valid, invalid, and duplicate rows gracefully', async () => {
  resetLocalDb();
  const csv = [
    'transactionId,customerId,amount,currency,timestamp,deviceId,deviceStatus,location,locationStatus,recentTransactionCount,failedAttempts,customerReferenceAmount',
    'TXN-B1,CUST-B1,100,USD,2026-12-18T09:00:00.000Z,DEV-B1,Known,Chicago US,Normal,1,0,500',
    'TXN-B2,CUST-B2,4500,USD,2026-12-18T09:05:00.000Z,DEV-B2,New,Berlin DE,Unusual,7,4,500',
    'TXN-B1,CUST-B1,100,USD,2026-12-18T09:00:00.000Z,DEV-B1,Known,Chicago US,Normal,1,0,500',
    ',CUST-BAD,-5,USD,bad,DEV-BAD,Known,NY,Normal,1,0,500',
  ].join('\n');

  const res = await batchAnalyze({
    headers: analystHeaders,
    body: JSON.stringify({ csv }),
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.totalSubmitted, 4);
  assert.equal(body.succeededCount, 2);
  assert.equal(body.failedCount, 2);
  assert.equal(body.highRiskCount, 1);

  const devicesRes = await getDevices({ headers: analystHeaders });
  assert.equal(devicesRes.statusCode, 200);
  const devicesBody = JSON.parse(devicesRes.body);
  assert.equal(devicesBody.count, 2);
  resetLocalDb();
});

test('Investigations CRUD supports opening cases, adding notes, and audit trail', async () => {
  resetLocalDb();
  await analyzeTransaction({
    headers: analystHeaders,
    body: JSON.stringify({
      transactionId: 'TXN-INV-1',
      customerId: 'CUST-INV-1',
      amount: 3500,
      currency: 'USD',
      timestamp: '2026-12-18T09:00:00.000Z',
      deviceId: 'DEV-INV-1',
      deviceStatus: 'New',
      location: 'Tokyo, JP',
      locationStatus: 'Unusual',
      recentTransactionCount: 6,
      failedAttempts: 3,
      customerReferenceAmount: 500,
    }),
  });

  const createRes = await investigations({
    httpMethod: 'POST',
    headers: analystHeaders,
    body: JSON.stringify({ transactionId: 'TXN-INV-1', note: 'Opening case for review.' }),
  });
  assert.equal(createRes.statusCode, 201);
  const created = JSON.parse(createRes.body).investigation;

  const patchRes = await investigations({
    httpMethod: 'PATCH',
    headers: analystHeaders,
    pathParameters: { id: created.investigationId },
    body: JSON.stringify({
      status: 'Escalated',
      assignedTo: 'senior.analyst@fraudshield.demo',
      note: 'Escalating due to 5-factor hit.',
    }),
  });
  assert.equal(patchRes.statusCode, 200);
  const updated = JSON.parse(patchRes.body).investigation;
  assert.equal(updated.status, 'Escalated');
  assert.equal(updated.notes.length, 2);
  assert.equal(updated.auditTrail.length, 2);
  resetLocalDb();
});

test('Bedrock explanation returns 503 when disabled and builds deterministic prompt', async () => {
  const res = await generateExplanation({
    headers: analystHeaders,
    pathParameters: { id: 'TXN-1' },
  });
  assert.equal(res.statusCode, 503);

  const prompt = buildExplanationPrompt({
    transactionId: 'TXN-1',
    customerId: 'CUST-1',
    amount: 4000,
    currency: 'USD',
    deviceId: 'DEV-1',
    deviceStatus: 'New',
    location: 'Frankfurt, DE',
    locationStatus: 'Unusual',
    transactionVelocity: 6,
    failedAttempts: 3,
    riskScore: 100,
    riskLevel: 'High',
    riskFactors: [{ label: 'New Device', points: 20, reason: 'Unrecognized device.' }],
  });
  assert.ok(prompt.includes('Deterministic Score: 100/100'));
  assert.ok(prompt.includes('New Device (+20 pts)'));
});
