import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateTransactionRisk } from './shared/riskEngine.js';
import { seedLocalStoreIfEmpty } from './shared/database.js';
import { handler as analyzeTransaction } from './functions/analyzeTransaction/index.js';
import { handler as getTransactions } from './functions/getTransactions/index.js';
import { handler as getRiskSummary } from './functions/getRiskSummary/index.js';
import { handler as getFraudAlerts } from './functions/getFraudAlerts/index.js';
import { handler as updateReviewStatus } from './functions/updateReviewStatus/index.js';
import { handler as getDevices } from './functions/getDevices/index.js';
import { handler as investigationsHandler } from './functions/investigations/index.js';
import { handler as batchAnalyze } from './functions/batchAnalyze/index.js';
import { handler as manageSettings } from './functions/manageSettings/index.js';
import { handler as generateExplanation } from './functions/generateExplanation/index.js';

process.env.USE_LOCAL_DB = process.env.USE_LOCAL_DB || 'true';
process.env.ALLOW_LOCAL_AUTH = process.env.ALLOW_LOCAL_AUTH || 'true';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_PATH = path.resolve(__dirname, '../sample-data/syntheticTransactions.json');

function buildSeedRecords() {
  if (!fs.existsSync(SEED_PATH)) return { transactions: [], alerts: [] };
  const raw = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
  const transactions = [];
  const alerts = [];

  for (const item of raw) {
    const evalRes = evaluateTransactionRisk(item);
    const status =
      evalRes.riskLevel === 'High'
        ? 'Pending'
        : evalRes.riskLevel === 'Medium'
          ? 'Under Review'
          : 'Resolved';

    transactions.push({
      ...item,
      riskScore: evalRes.riskScore,
      riskLevel: evalRes.riskLevel,
      riskFactors: evalRes.riskFactors,
      allFactorChecks: evalRes.allFactorChecks,
      explanation: evalRes.explanation,
      recommendedAction: evalRes.recommendedAction,
      engineVersion: evalRes.engineVersion,
      status,
      analyzedBy: 'seed@fraudshield.demo',
      createdAt: item.timestamp,
      updatedAt: item.timestamp,
      auditTrail: [
        {
          status,
          notes: `Synthetic seed evaluation (${evalRes.riskLevel} Risk).`,
          updatedBy: 'FraudShield-Seed',
          updatedAt: item.timestamp,
        },
      ],
    });

    if (evalRes.shouldCreateAlert) {
      alerts.push({
        alertId: `ALT-${item.transactionId}`,
        transactionId: item.transactionId,
        customerId: item.customerId,
        amount: item.amount,
        currency: item.currency,
        riskScore: evalRes.riskScore,
        severity: 'High',
        status: 'Pending',
        summary: evalRes.explanation,
        riskFactors: evalRes.riskFactors,
        createdAt: item.timestamp,
        updatedAt: item.timestamp,
        auditTrail: [
          {
            status: 'Pending',
            notes: 'High-risk alert generated from synthetic seed.',
            updatedBy: 'FraudShield-Seed',
            updatedAt: item.timestamp,
          },
        ],
      });
    }
  }
  return { transactions, alerts };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 2_000_000) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

async function routeRequest(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Demo-Role,X-Demo-User',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,OPTIONS',
    });
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;
  const queryStringParameters = Object.fromEntries(url.searchParams.entries());
  const body =
    req.method === 'POST' || req.method === 'PATCH' || req.method === 'PUT'
      ? await readBody(req)
      : undefined;

  const baseEvent = {
    httpMethod: req.method,
    requestContext: { http: { method: req.method } },
    headers: req.headers,
    queryStringParameters,
    body,
    pathParameters: {},
  };

  let lambdaRes;

  if (req.method === 'GET' && pathname === '/health') {
    lambdaRes = {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ status: 'ok', mode: 'local-v1-v2', timestamp: new Date().toISOString() }),
    };
  } else if (req.method === 'POST' && pathname === '/transactions/analyze') {
    lambdaRes = await analyzeTransaction(baseEvent);
  } else if (req.method === 'POST' && pathname === '/transactions/batch') {
    lambdaRes = await batchAnalyze(baseEvent);
  } else if (req.method === 'POST' && /^\/transactions\/[^/]+\/explain$/.test(pathname)) {
    const id = decodeURIComponent(pathname.split('/')[2]);
    lambdaRes = await generateExplanation({ ...baseEvent, pathParameters: { id } });
  } else if (req.method === 'GET' && pathname === '/transactions') {
    lambdaRes = await getTransactions(baseEvent);
  } else if (req.method === 'GET' && pathname.startsWith('/transactions/')) {
    const id = decodeURIComponent(pathname.slice('/transactions/'.length));
    lambdaRes = await getTransactions({ ...baseEvent, pathParameters: { id } });
  } else if (req.method === 'GET' && pathname === '/dashboard') {
    lambdaRes = await getRiskSummary(baseEvent);
  } else if (req.method === 'GET' && pathname === '/alerts') {
    lambdaRes = await getFraudAlerts(baseEvent);
  } else if (req.method === 'PATCH' && /^\/alerts\/[^/]+\/status$/.test(pathname)) {
    const id = decodeURIComponent(pathname.split('/')[2]);
    lambdaRes = await updateReviewStatus({ ...baseEvent, pathParameters: { id } });
  } else if (req.method === 'GET' && pathname === '/devices') {
    lambdaRes = await getDevices(baseEvent);
  } else if ((req.method === 'GET' || req.method === 'POST') && pathname === '/investigations') {
    lambdaRes = await investigationsHandler(baseEvent);
  } else if (req.method === 'PATCH' && pathname.startsWith('/investigations/')) {
    const id = decodeURIComponent(pathname.slice('/investigations/'.length));
    lambdaRes = await investigationsHandler({ ...baseEvent, pathParameters: { id } });
  } else if ((req.method === 'GET' || req.method === 'PUT') && pathname === '/settings/rules') {
    lambdaRes = await manageSettings(baseEvent);
  } else {
    lambdaRes = {
      statusCode: 404,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ error: `Route ${req.method} ${pathname} not found.` }),
    };
  }

  res.writeHead(lambdaRes.statusCode, lambdaRes.headers);
  res.end(lambdaRes.body);
}

const seed = buildSeedRecords();
await seedLocalStoreIfEmpty(seed.transactions, seed.alerts);

const PORT = Number(process.env.PORT || 4000);
const server = http.createServer((req, res) => {
  routeRequest(req, res).catch((err) => {
    console.error('Local server error:', err);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Internal server error.' }));
  });
});

server.listen(PORT, () => {
  console.log(`FraudShield AI local API running at http://localhost:${PORT}`);
});
