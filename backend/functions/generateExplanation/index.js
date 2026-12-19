import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { getTransactionById } from '../../shared/database.js';
import { jsonResponse, requireRole } from '../../shared/http.js';

let bedrockClient;
function getBedrockClient() {
  if (!bedrockClient) {
    bedrockClient = new BedrockRuntimeClient({ region: process.env.AWS_REGION || 'us-east-1' });
  }
  return bedrockClient;
}

export function buildExplanationPrompt(txn) {
  const factorsText = (txn.riskFactors || []).length
    ? txn.riskFactors.map((f) => `- ${f.label} (+${f.points} pts): ${f.reason}`).join('\n')
    : '- No risk factors triggered.';

  return [
    'You are an assistant for FraudShield AI, a decision-support transaction monitoring system.',
    'Explain the deterministic rule engine outcome clearly for a fraud analyst in 3-4 concise sentences.',
    'Do NOT claim fraud is confirmed with certainty and do NOT describe the score as a probability.',
    '',
    `Transaction ID: ${txn.transactionId}`,
    `Customer Reference: ${txn.customerId}`,
    `Amount: ${txn.amount} ${txn.currency}`,
    `Device: ${txn.deviceId} (${txn.deviceStatus})`,
    `Location: ${txn.location} (${txn.locationStatus})`,
    `Velocity: ${txn.transactionVelocity}, Failed Attempts: ${txn.failedAttempts}`,
    `Deterministic Score: ${txn.riskScore}/100 (${txn.riskLevel} Risk)`,
    'Triggered Factors:',
    factorsText,
  ].join('\n');
}

export async function handler(event) {
  const authCheck = requireRole(event, ['Administrator', 'Fraud Analyst']);
  if (!authCheck.ok) return authCheck.response;

  const transactionId = event?.pathParameters?.id;
  if (!transactionId) {
    return jsonResponse(400, { error: 'Transaction ID path parameter is required.' });
  }

  if (process.env.BEDROCK_ENABLED !== 'true') {
    return jsonResponse(503, {
      error: 'Amazon Bedrock explanation (Level 2) is disabled or not yet configured in this environment.',
      bedrockEnabled: false,
    });
  }

  try {
    const txn = await getTransactionById(transactionId);
    if (!txn) {
      return jsonResponse(404, { error: `Transaction "${transactionId}" not found.` });
    }

    const modelId = process.env.BEDROCK_MODEL_ID || 'amazon.nova-micro-v1:0';
    const prompt = buildExplanationPrompt(txn);

    const response = await getBedrockClient().send(
      new ConverseCommand({
        modelId,
        messages: [{ role: 'user', content: [{ text: prompt }] }],
        inferenceConfig: { maxTokens: 250, temperature: 0.2 },
      })
    );

    const narrative =
      response?.output?.message?.content?.map((c) => c.text).filter(Boolean).join('\n') || '';

    return jsonResponse(200, {
      transactionId: txn.transactionId,
      modelId,
      bedrockEnabled: true,
      narrative,
    });
  } catch (err) {
    console.error('generateExplanation error:', err);
    return jsonResponse(502, {
      error: 'Failed to generate Amazon Bedrock explanation.',
      details: err.message,
    });
  }
}
