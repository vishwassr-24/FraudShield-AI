import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_RISK_RULES } from './defaultRules.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_DB_PATH = path.resolve(__dirname, '../.local-db.json');

export const TABLES = {
  TRANSACTIONS: process.env.TRANSACTIONS_TABLE || 'FraudShieldTransactions',
  DEVICES: process.env.DEVICES_TABLE || 'FraudShieldDevices',
  ALERTS: process.env.ALERTS_TABLE || 'FraudShieldAlerts',
  INVESTIGATIONS: process.env.INVESTIGATIONS_TABLE || 'FraudShieldInvestigations',
  CONFIG: process.env.CONFIG_TABLE || 'FraudShieldConfig',
};

export class DuplicateTransactionError extends Error {
  constructor(transactionId) {
    super(`Transaction "${transactionId}" already exists.`);
    this.name = 'DuplicateTransactionError';
    this.statusCode = 409;
  }
}

export class NotFoundError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NotFoundError';
    this.statusCode = 404;
  }
}

function isLocalMode() {
  return process.env.USE_LOCAL_DB === 'true';
}

let docClient;
function getDocClient() {
  if (!docClient) {
    const client = new DynamoDBClient({ region: process.env.AWS_REGION || 'us-east-1' });
    docClient = DynamoDBDocumentClient.from(client, {
      marshallOptions: { removeUndefinedValues: true },
    });
  }
  return docClient;
}

function readLocalStore() {
  if (!fs.existsSync(LOCAL_DB_PATH)) {
    const initial = {
      transactions: [],
      devices: [],
      alerts: [],
      investigations: [],
      rulesConfig: null,
    };
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(initial, null, 2));
    return initial;
  }
  const parsed = JSON.parse(fs.readFileSync(LOCAL_DB_PATH, 'utf8'));
  return {
    transactions: parsed.transactions || [],
    devices: parsed.devices || [],
    alerts: parsed.alerts || [],
    investigations: parsed.investigations || [],
    rulesConfig: parsed.rulesConfig || null,
  };
}

function writeLocalStore(store) {
  fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(store, null, 2));
}

export async function getTransactionById(transactionId) {
  if (isLocalMode()) {
    const store = readLocalStore();
    return store.transactions.find((t) => t.transactionId === transactionId) || null;
  }
  const res = await getDocClient().send(
    new GetCommand({ TableName: TABLES.TRANSACTIONS, Key: { transactionId } })
  );
  return res.Item || null;
}

export async function getCustomerContext(customerId) {
  if (isLocalMode()) {
    const store = readLocalStore();
    const customerDevices = store.devices
      .filter((d) => d.customerId === customerId && d.trusted !== false)
      .map((d) => d.deviceId);
    const customerTxns = store.transactions
      .filter((t) => t.customerId === customerId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return {
      knownDeviceIds: customerDevices.length > 0 ? customerDevices : null,
      previousLocation: customerTxns[0]?.location || null,
      customerReferenceAmount:
        customerTxns.length > 0
          ? Math.round(
              (customerTxns.reduce((sum, t) => sum + Number(t.amount || 0), 0) /
                customerTxns.length) *
                100
            ) / 100
          : null,
    };
  }

  const [devicesRes, txnsRes] = await Promise.all([
    getDocClient().send(
      new ScanCommand({
        TableName: TABLES.DEVICES,
        FilterExpression: 'customerId = :cid',
        ExpressionAttributeValues: { ':cid': customerId },
      })
    ),
    getDocClient().send(
      new ScanCommand({
        TableName: TABLES.TRANSACTIONS,
        FilterExpression: 'customerId = :cid',
        ExpressionAttributeValues: { ':cid': customerId },
      })
    ),
  ]);

  const devices = (devicesRes.Items || [])
    .filter((d) => d.trusted !== false)
    .map((d) => d.deviceId);
  const txns = (txnsRes.Items || []).sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
  );

  return {
    knownDeviceIds: devices.length > 0 ? devices : null,
    previousLocation: txns[0]?.location || null,
    customerReferenceAmount:
      txns.length > 0
        ? Math.round(
            (txns.reduce((sum, t) => sum + Number(t.amount || 0), 0) / txns.length) * 100
          ) / 100
        : null,
  };
}

export async function saveTransaction(item) {
  if (isLocalMode()) {
    const store = readLocalStore();
    if (store.transactions.some((t) => t.transactionId === item.transactionId)) {
      throw new DuplicateTransactionError(item.transactionId);
    }
    store.transactions.unshift(item);

    const existingDevice = store.devices.find(
      (d) => d.deviceId === item.deviceId && d.customerId === item.customerId
    );
    if (!existingDevice) {
      store.devices.push({
        deviceId: item.deviceId,
        customerId: item.customerId,
        trusted: item.deviceStatus === 'Known',
        firstSeenAt: item.createdAt,
        lastSeenAt: item.createdAt,
        lastLocation: item.location,
      });
    } else {
      existingDevice.lastSeenAt = item.createdAt;
      existingDevice.lastLocation = item.location;
    }

    writeLocalStore(store);
    return item;
  }

  try {
    await getDocClient().send(
      new PutCommand({
        TableName: TABLES.TRANSACTIONS,
        Item: item,
        ConditionExpression: 'attribute_not_exists(transactionId)',
      })
    );
  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') {
      throw new DuplicateTransactionError(item.transactionId);
    }
    throw err;
  }

  await getDocClient().send(
    new PutCommand({
      TableName: TABLES.DEVICES,
      Item: {
        deviceId: item.deviceId,
        customerId: item.customerId,
        trusted: item.deviceStatus === 'Known',
        lastSeenAt: item.createdAt,
        lastLocation: item.location,
      },
    })
  );

  return item;
}

export async function saveAlert(alertItem) {
  if (isLocalMode()) {
    const store = readLocalStore();
    store.alerts.unshift(alertItem);
    writeLocalStore(store);
    return alertItem;
  }
  await getDocClient().send(
    new PutCommand({
      TableName: TABLES.ALERTS,
      Item: alertItem,
    })
  );
  return alertItem;
}

export async function listTransactions({ riskLevel, status, search } = {}) {
  let items;
  if (isLocalMode()) {
    items = [...readLocalStore().transactions];
  } else {
    const res = await getDocClient().send(new ScanCommand({ TableName: TABLES.TRANSACTIONS }));
    items = res.Items || [];
  }

  return items
    .filter((item) => {
      if (riskLevel && riskLevel !== 'All' && item.riskLevel !== riskLevel) return false;
      if (status && status !== 'All' && item.status !== status) return false;
      if (search) {
        const q = search.toLowerCase();
        const hay = `${item.transactionId} ${item.customerId} ${item.location} ${item.deviceId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function listAlerts({ status, severity } = {}) {
  let items;
  if (isLocalMode()) {
    items = [...readLocalStore().alerts];
  } else {
    const res = await getDocClient().send(new ScanCommand({ TableName: TABLES.ALERTS }));
    items = res.Items || [];
  }

  return items
    .filter((item) => {
      if (status && status !== 'All' && item.status !== status) return false;
      if (severity && severity !== 'All' && item.severity !== severity) return false;
      return true;
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function listDevices() {
  if (isLocalMode()) {
    return [...readLocalStore().devices];
  }
  const res = await getDocClient().send(new ScanCommand({ TableName: TABLES.DEVICES }));
  return res.Items || [];
}

export async function updateAlertAndTransactionStatus({
  alertId,
  status,
  notes,
  updatedBy,
}) {
  const updatedAt = new Date().toISOString();

  if (isLocalMode()) {
    const store = readLocalStore();
    const alert = store.alerts.find((a) => a.alertId === alertId);
    if (!alert) {
      throw new NotFoundError(`Alert "${alertId}" not found.`);
    }

    const auditEntry = {
      status,
      notes: notes || '',
      updatedBy: updatedBy || 'analyst@demo.fraudshield',
      updatedAt,
    };

    alert.status = status;
    alert.updatedAt = updatedAt;
    alert.auditTrail = [...(alert.auditTrail || []), auditEntry];

    const txn = store.transactions.find((t) => t.transactionId === alert.transactionId);
    if (txn) {
      txn.status = status;
      txn.updatedAt = updatedAt;
      txn.auditTrail = [...(txn.auditTrail || []), auditEntry];
    }

    writeLocalStore(store);
    return alert;
  }

  const existing = await getDocClient().send(
    new GetCommand({ TableName: TABLES.ALERTS, Key: { alertId } })
  );
  if (!existing.Item) {
    throw new NotFoundError(`Alert "${alertId}" not found.`);
  }

  const auditEntry = {
    status,
    notes: notes || '',
    updatedBy: updatedBy || 'analyst@demo.fraudshield',
    updatedAt,
  };

  const updatedAlert = await getDocClient().send(
    new UpdateCommand({
      TableName: TABLES.ALERTS,
      Key: { alertId },
      UpdateExpression:
        'SET #s = :status, updatedAt = :updatedAt, auditTrail = list_append(if_not_exists(auditTrail, :empty), :entry)',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: {
        ':status': status,
        ':updatedAt': updatedAt,
        ':empty': [],
        ':entry': [auditEntry],
      },
      ReturnValues: 'ALL_NEW',
    })
  );

  if (existing.Item.transactionId) {
    await getDocClient().send(
      new UpdateCommand({
        TableName: TABLES.TRANSACTIONS,
        Key: { transactionId: existing.Item.transactionId },
        UpdateExpression:
          'SET #s = :status, updatedAt = :updatedAt, auditTrail = list_append(if_not_exists(auditTrail, :empty), :entry)',
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: {
          ':status': status,
          ':updatedAt': updatedAt,
          ':empty': [],
          ':entry': [auditEntry],
        },
      })
    );
  }

  return updatedAlert.Attributes;
}

export async function listInvestigations({ status } = {}) {
  let items;
  if (isLocalMode()) {
    items = [...readLocalStore().investigations];
  } else {
    const res = await getDocClient().send(new ScanCommand({ TableName: TABLES.INVESTIGATIONS }));
    items = res.Items || [];
  }
  return items
    .filter((item) => (!status || status === 'All' ? true : item.status === status))
    .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
}

export async function createInvestigation(item) {
  if (isLocalMode()) {
    const store = readLocalStore();
    store.investigations.unshift(item);
    writeLocalStore(store);
    return item;
  }
  await getDocClient().send(
    new PutCommand({
      TableName: TABLES.INVESTIGATIONS,
      Item: item,
      ConditionExpression: 'attribute_not_exists(investigationId)',
    })
  );
  return item;
}

export async function updateInvestigation({
  investigationId,
  status,
  assignedTo,
  note,
  updatedBy,
}) {
  const updatedAt = new Date().toISOString();

  if (isLocalMode()) {
    const store = readLocalStore();
    const inv = store.investigations.find((i) => i.investigationId === investigationId);
    if (!inv) {
      throw new NotFoundError(`Investigation "${investigationId}" not found.`);
    }
    if (status) inv.status = status;
    if (assignedTo !== undefined) inv.assignedTo = assignedTo;
    inv.updatedAt = updatedAt;

    if (note) {
      inv.notes = [
        ...(inv.notes || []),
        { text: note, author: updatedBy, createdAt: updatedAt },
      ];
    }

    inv.auditTrail = [
      ...(inv.auditTrail || []),
      {
        status: inv.status,
        assignedTo: inv.assignedTo,
        note: note || '',
        updatedBy,
        updatedAt,
      },
    ];
    writeLocalStore(store);
    return inv;
  }

  const existing = await getDocClient().send(
    new GetCommand({ TableName: TABLES.INVESTIGATIONS, Key: { investigationId } })
  );
  if (!existing.Item) {
    throw new NotFoundError(`Investigation "${investigationId}" not found.`);
  }

  const current = existing.Item;
  const nextStatus = status || current.status;
  const nextAssignee = assignedTo !== undefined ? assignedTo : current.assignedTo;
  const nextNotes = note
    ? [...(current.notes || []), { text: note, author: updatedBy, createdAt: updatedAt }]
    : current.notes || [];
  const nextAudit = [
    ...(current.auditTrail || []),
    {
      status: nextStatus,
      assignedTo: nextAssignee,
      note: note || '',
      updatedBy,
      updatedAt,
    },
  ];

  const updated = await getDocClient().send(
    new UpdateCommand({
      TableName: TABLES.INVESTIGATIONS,
      Key: { investigationId },
      UpdateExpression:
        'SET #s = :status, assignedTo = :assignedTo, notes = :notes, auditTrail = :auditTrail, updatedAt = :updatedAt',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: {
        ':status': nextStatus,
        ':assignedTo': nextAssignee,
        ':notes': nextNotes,
        ':auditTrail': nextAudit,
        ':updatedAt': updatedAt,
      },
      ReturnValues: 'ALL_NEW',
    })
  );

  return updated.Attributes;
}

export async function getRulesConfig() {
  if (isLocalMode()) {
    const store = readLocalStore();
    return store.rulesConfig || DEFAULT_RISK_RULES;
  }
  try {
    const res = await getDocClient().send(
      new GetCommand({ TableName: TABLES.CONFIG, Key: { configKey: 'RISK_RULES' } })
    );
    return res.Item?.rules || DEFAULT_RISK_RULES;
  } catch {
    return DEFAULT_RISK_RULES;
  }
}

export async function saveRulesConfig(rules, updatedBy) {
  const record = {
    configKey: 'RISK_RULES',
    rules,
    updatedBy,
    updatedAt: new Date().toISOString(),
  };

  if (isLocalMode()) {
    const store = readLocalStore();
    store.rulesConfig = rules;
    writeLocalStore(store);
    return record;
  }

  await getDocClient().send(
    new PutCommand({
      TableName: TABLES.CONFIG,
      Item: record,
    })
  );
  return record;
}

export async function seedLocalStoreIfEmpty(seedTransactions = [], seedAlerts = []) {
  if (!isLocalMode()) return;
  const store = readLocalStore();
  if (store.transactions.length === 0 && seedTransactions.length > 0) {
    store.transactions = seedTransactions;
    store.alerts = seedAlerts;
    store.devices = seedTransactions.map((t) => ({
      deviceId: t.deviceId,
      customerId: t.customerId,
      trusted: t.deviceStatus === 'Known',
      firstSeenAt: t.createdAt,
      lastSeenAt: t.createdAt,
      lastLocation: t.location,
    }));
    store.investigations = seedAlerts.map((a, idx) => ({
      investigationId: `INV-DEMO-${100 + idx}`,
      transactionId: a.transactionId,
      alertId: a.alertId,
      customerId: a.customerId,
      status: 'Open',
      priority: 'High',
      assignedTo: 'analyst@fraudshield.demo',
      summary: a.summary,
      notes: [
        {
          text: 'Initial high-risk alert opened from synthetic seed.',
          author: 'FraudShield-Seed',
          createdAt: a.createdAt,
        },
      ],
      createdAt: a.createdAt,
      updatedAt: a.createdAt,
      auditTrail: [
        {
          status: 'Open',
          assignedTo: 'analyst@fraudshield.demo',
          note: 'Investigation created from high-risk alert.',
          updatedBy: 'FraudShield-Seed',
          updatedAt: a.createdAt,
        },
      ],
    }));
    writeLocalStore(store);
  }
}
