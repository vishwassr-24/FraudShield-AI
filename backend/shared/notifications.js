import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';

let snsClient;
function getSnsClient() {
  if (!snsClient) {
    snsClient = new SNSClient({ region: process.env.AWS_REGION || 'us-east-1' });
  }
  return snsClient;
}

/**
 * Publishes an SNS notification for High-risk transactions.
 * Fault-isolated: failures are logged and returned as metadata so they never
 * break transaction analysis or DynamoDB persistence.
 */
export async function sendHighRiskAlertNotification(alert, transaction) {
  const topicArn = process.env.SNS_TOPIC_ARN;
  if (!topicArn) {
    return { sent: false, skipped: true, reason: 'SNS_TOPIC_ARN not configured' };
  }

  try {
    const message = {
      system: 'FraudShield AI',
      alertId: alert.alertId,
      transactionId: transaction.transactionId,
      customerId: transaction.customerId,
      amount: `${transaction.amount} ${transaction.currency}`,
      riskScore: transaction.riskScore,
      riskLevel: transaction.riskLevel,
      triggeredFactors: (transaction.riskFactors || []).map((f) => `${f.label} (+${f.points})`),
      createdAt: alert.createdAt,
    };

    const result = await getSnsClient().send(
      new PublishCommand({
        TopicArn: topicArn,
        Subject: `[FraudShield AI] High-Risk Alert: ${transaction.transactionId} (Score ${transaction.riskScore}/100)`,
        Message: JSON.stringify(message, null, 2),
      })
    );

    return { sent: true, messageId: result.MessageId };
  } catch (err) {
    console.error('SNS notification failed (non-fatal):', err);
    return { sent: false, error: err.message };
  }
}
