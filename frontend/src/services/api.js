const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000').replace(/\/$/, '');

async function apiRequest(path, { method = 'GET', body, session } = {}) {
  const headers = {
    'Content-Type': 'application/json',
  };

  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
    headers['X-Demo-Role'] = session.role || 'Fraud Analyst';
    headers['X-Demo-User'] = session.email || 'analyst@fraudshield.demo';
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.details
      ? `${data.error} ${Array.isArray(data.details) ? data.details.join(' ') : data.details}`
      : data.error || `Request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export function fetchDashboardSummary(session) {
  return apiRequest('/dashboard', { session });
}

export function fetchTransactions(session, params = {}) {
  const qs = new URLSearchParams();
  if (params.riskLevel && params.riskLevel !== 'All') qs.set('riskLevel', params.riskLevel);
  if (params.status && params.status !== 'All') qs.set('status', params.status);
  if (params.search) qs.set('search', params.search);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest(`/transactions${suffix}`, { session });
}

export function fetchTransactionById(session, id) {
  return apiRequest(`/transactions/${encodeURIComponent(id)}`, { session });
}

export function analyzeTransaction(session, payload) {
  return apiRequest('/transactions/analyze', {
    method: 'POST',
    body: payload,
    session,
  });
}

export function batchAnalyzeTransactions(session, payload) {
  return apiRequest('/transactions/batch', {
    method: 'POST',
    body: payload,
    session,
  });
}

export function requestBedrockExplanation(session, transactionId) {
  return apiRequest(`/transactions/${encodeURIComponent(transactionId)}/explain`, {
    method: 'POST',
    session,
  });
}

export function fetchAlerts(session, params = {}) {
  const qs = new URLSearchParams();
  if (params.status && params.status !== 'All') qs.set('status', params.status);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest(`/alerts${suffix}`, { session });
}

export function updateAlertStatus(session, alertId, payload) {
  return apiRequest(`/alerts/${encodeURIComponent(alertId)}/status`, {
    method: 'PATCH',
    body: payload,
    session,
  });
}

export function fetchDevices(session) {
  return apiRequest('/devices', { session });
}

export function fetchInvestigations(session, params = {}) {
  const qs = new URLSearchParams();
  if (params.status && params.status !== 'All') qs.set('status', params.status);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest(`/investigations${suffix}`, { session });
}

export function createInvestigation(session, payload) {
  return apiRequest('/investigations', {
    method: 'POST',
    body: payload,
    session,
  });
}

export function updateInvestigation(session, id, payload) {
  return apiRequest(`/investigations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
    session,
  });
}

export function fetchRulesConfig(session) {
  return apiRequest('/settings/rules', { session });
}

export function updateRulesConfig(session, payload) {
  return apiRequest('/settings/rules', {
    method: 'PUT',
    body: payload,
    session,
  });
}
