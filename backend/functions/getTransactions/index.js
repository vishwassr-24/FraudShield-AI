import { getTransactionById, listTransactions } from '../../shared/database.js';
import { jsonResponse, requireRole } from '../../shared/http.js';

export async function handler(event) {
  const authCheck = requireRole(event, ['Administrator', 'Fraud Analyst']);
  if (!authCheck.ok) return authCheck.response;

  try {
    const id = event?.pathParameters?.id;
    if (id) {
      const txn = await getTransactionById(id);
      if (!txn) {
        return jsonResponse(404, { error: `Transaction "${id}" not found.` });
      }
      return jsonResponse(200, { transaction: txn });
    }

    const qs = event?.queryStringParameters || {};
    const transactions = await listTransactions({
      riskLevel: qs.riskLevel,
      status: qs.status,
      search: qs.search,
    });

    return jsonResponse(200, {
      count: transactions.length,
      transactions,
    });
  } catch (err) {
    console.error('getTransactions error:', err);
    return jsonResponse(500, { error: 'Failed to retrieve transactions.' });
  }
}
