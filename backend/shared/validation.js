const ALLOWED_CURRENCIES = new Set(['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'SGD']);
const ALLOWED_DEVICE_STATUSES = new Set(['Known', 'New']);
const ALLOWED_LOCATION_STATUSES = new Set(['Normal', 'Unusual']);
const ALLOWED_REVIEW_STATUSES = new Set([
  'Pending',
  'Under Review',
  'Escalated',
  'Confirmed Fraud',
  'False Positive',
  'Resolved',
]);

// Reject keys that resemble sensitive real-world payment credentials or PII.
const FORBIDDEN_FIELDS = ['cardNumber', 'cvv', 'cvc', 'pin', 'password', 'ssn', 'pan'];

const ID_PATTERN = /^[A-Za-z0-9_-]{2,64}$/;

/**
 * Validates and normalizes a transaction payload before risk evaluation.
 * Returns `{ valid: true, value }` or `{ valid: false, errors: string[] }`.
 */
export function validateTransactionInput(payload) {
  const errors = [];

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, errors: ['Request body must be a JSON object.'] };
  }

  for (const forbidden of FORBIDDEN_FIELDS) {
    if (forbidden in payload) {
      errors.push(`Field "${forbidden}" is forbidden. Use synthetic demo identifiers only.`);
    }
  }

  const transactionId = typeof payload.transactionId === 'string' ? payload.transactionId.trim() : '';
  if (!transactionId || !ID_PATTERN.test(transactionId)) {
    errors.push('transactionId is required (2-64 alphanumeric, dash, or underscore characters).');
  }

  const customerId = typeof payload.customerId === 'string'
    ? payload.customerId.trim()
    : (typeof payload.customerReference === 'string' ? payload.customerReference.trim() : '');
  if (!customerId || !ID_PATTERN.test(customerId)) {
    errors.push('customerId (or customerReference) is required (2-64 alphanumeric, dash, or underscore characters).');
  }

  const amount = Number(payload.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) {
    errors.push('amount must be a positive number up to 10,000,000.');
  }

  const currency = typeof payload.currency === 'string' ? payload.currency.trim().toUpperCase() : '';
  if (!ALLOWED_CURRENCIES.has(currency)) {
    errors.push(`currency must be one of: ${Array.from(ALLOWED_CURRENCIES).join(', ')}.`);
  }

  const timestampRaw = payload.timestamp ?? payload.createdAt;
  const parsedDate = timestampRaw ? new Date(timestampRaw) : null;
  if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
    errors.push('timestamp must be a valid ISO-8601 date/time string.');
  }

  const deviceId = typeof payload.deviceId === 'string' ? payload.deviceId.trim() : '';
  if (!deviceId || !ID_PATTERN.test(deviceId)) {
    errors.push('deviceId is required (2-64 alphanumeric, dash, or underscore characters).');
  }

  const deviceStatus = typeof payload.deviceStatus === 'string' ? payload.deviceStatus.trim() : '';
  if (!ALLOWED_DEVICE_STATUSES.has(deviceStatus)) {
    errors.push('deviceStatus must be "Known" or "New".');
  }

  const location = typeof payload.location === 'string' ? payload.location.trim() : '';
  if (location.length < 2 || location.length > 100) {
    errors.push('location is required (2-100 characters).');
  }

  const locationStatus = payload.locationStatus === undefined || payload.locationStatus === ''
    ? 'Normal'
    : String(payload.locationStatus).trim();
  if (!ALLOWED_LOCATION_STATUSES.has(locationStatus)) {
    errors.push('locationStatus must be "Normal" or "Unusual".');
  }

  const velocityRaw = payload.transactionVelocity ?? payload.recentTransactionCount;
  const transactionVelocity = Number(velocityRaw);
  if (!Number.isInteger(transactionVelocity) || transactionVelocity < 0 || transactionVelocity > 10_000) {
    errors.push('recentTransactionCount (transactionVelocity) must be a non-negative integer.');
  }

  const failedAttempts = Number(payload.failedAttempts);
  if (!Number.isInteger(failedAttempts) || failedAttempts < 0 || failedAttempts > 1_000) {
    errors.push('failedAttempts must be a non-negative integer.');
  }

  let customerReferenceAmount;
  if (payload.customerReferenceAmount !== undefined && payload.customerReferenceAmount !== null && payload.customerReferenceAmount !== '') {
    customerReferenceAmount = Number(payload.customerReferenceAmount);
    if (!Number.isFinite(customerReferenceAmount) || customerReferenceAmount <= 0) {
      errors.push('customerReferenceAmount must be a positive number when provided.');
    }
  }

  const previousLocation = typeof payload.previousLocation === 'string'
    ? payload.previousLocation.trim()
    : undefined;

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    value: {
      transactionId,
      customerId,
      amount: Math.round(amount * 100) / 100,
      currency,
      timestamp: parsedDate.toISOString(),
      deviceId,
      deviceStatus,
      location,
      locationStatus,
      previousLocation,
      transactionVelocity,
      failedAttempts,
      ...(customerReferenceAmount !== undefined ? { customerReferenceAmount } : {}),
    },
  };
}

/**
 * Validates review status updates for alerts/transactions/investigations.
 */
export function validateReviewStatusUpdate(payload) {
  const errors = [];
  if (!payload || typeof payload !== 'object') {
    return { valid: false, errors: ['Request body must be a JSON object.'] };
  }

  const status = typeof payload.status === 'string' ? payload.status.trim() : '';
  if (!ALLOWED_REVIEW_STATUSES.has(status)) {
    errors.push(`status must be one of: ${Array.from(ALLOWED_REVIEW_STATUSES).join(', ')}.`);
  }

  const notes = typeof payload.notes === 'string' ? payload.notes.trim() : '';
  if (notes.length > 1000) {
    errors.push('notes must be 1000 characters or fewer.');
  }

  return errors.length > 0
    ? { valid: false, errors }
    : { valid: true, value: { status, notes } };
}
