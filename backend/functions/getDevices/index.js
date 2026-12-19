import { listDevices, listTransactions } from '../../shared/database.js';
import { jsonResponse, requireRole } from '../../shared/http.js';

export async function handler(event) {
  const authCheck = requireRole(event, ['Administrator', 'Fraud Analyst']);
  if (!authCheck.ok) return authCheck.response;

  try {
    const [devices, transactions] = await Promise.all([
      listDevices(),
      listTransactions(),
    ]);

    const txnStatsByDevice = new Map();
    for (const txn of transactions) {
      const entry = txnStatsByDevice.get(txn.deviceId) || {
        deviceId: txn.deviceId,
        customers: new Set(),
        locations: new Set(),
        totalTransactions: 0,
        highRiskCount: 0,
        maxRiskScore: 0,
        latestSeenAt: txn.createdAt,
      };
      entry.customers.add(txn.customerId);
      entry.locations.add(txn.location);
      entry.totalTransactions += 1;
      if (txn.riskLevel === 'High') entry.highRiskCount += 1;
      entry.maxRiskScore = Math.max(entry.maxRiskScore, Number(txn.riskScore || 0));
      if (new Date(txn.createdAt) > new Date(entry.latestSeenAt)) {
        entry.latestSeenAt = txn.createdAt;
      }
      txnStatsByDevice.set(txn.deviceId, entry);
    }

    const enrichedDevices = new Map();
    for (const dev of devices) {
      const stats = txnStatsByDevice.get(dev.deviceId);
      enrichedDevices.set(dev.deviceId, {
        deviceId: dev.deviceId,
        customerId: dev.customerId,
        trusted: dev.trusted !== false,
        firstSeenAt: dev.firstSeenAt || dev.lastSeenAt,
        lastSeenAt: stats?.latestSeenAt || dev.lastSeenAt,
        lastLocation: dev.lastLocation,
        associatedCustomers: stats ? Array.from(stats.customers) : [dev.customerId],
        sharedAcrossCustomers: stats ? stats.customers.size > 1 : false,
        totalTransactions: stats?.totalTransactions || 0,
        highRiskCount: stats?.highRiskCount || 0,
        maxRiskScore: stats?.maxRiskScore || 0,
      });
    }

    const list = Array.from(enrichedDevices.values()).sort(
      (a, b) => b.maxRiskScore - a.maxRiskScore || b.totalTransactions - a.totalTransactions
    );

    return jsonResponse(200, {
      count: list.length,
      devices: list,
    });
  } catch (err) {
    console.error('getDevices error:', err);
    return jsonResponse(500, { error: 'Failed to retrieve device intelligence.' });
  }
}
