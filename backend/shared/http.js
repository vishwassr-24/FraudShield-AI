/**
 * Extracts caller identity and role from API Gateway Cognito JWT authorizer claims,
 * or from local dev headers when running in explicit local dev mode.
 */
export function getAuthContext(event) {
  const claims = event?.requestContext?.authorizer?.jwt?.claims || event?.requestContext?.authorizer?.claims;

  if (claims) {
    const rawGroups = claims['cognito:groups'];
    const groups = Array.isArray(rawGroups)
      ? rawGroups
      : typeof rawGroups === 'string'
        ? rawGroups.replace(/[\[\]]/g, '').split(',').map((s) => s.trim()).filter(Boolean)
        : [];

    const role = groups.includes('Administrator')
      ? 'Administrator'
      : groups.includes('FraudAnalyst') || groups.includes('Fraud Analyst')
        ? 'Fraud Analyst'
        : null;

    return {
      authenticated: Boolean(claims.sub),
      userId: claims.sub,
      email: claims.email || claims['cognito:username'] || 'unknown',
      role,
    };
  }

  // Local development bypass only when explicitly running local dev server
  if (process.env.ALLOW_LOCAL_AUTH === 'true') {
    const headers = Object.fromEntries(
      Object.entries(event?.headers || {}).map(([k, v]) => [k.toLowerCase(), v])
    );
    const authHeader = headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return { authenticated: false, userId: null, email: null, role: null };
    }
    const roleHeader = headers['x-demo-role'];
    const role = roleHeader === 'Administrator' ? 'Administrator' : 'Fraud Analyst';
    return {
      authenticated: true,
      userId: 'local-demo-user',
      email: headers['x-demo-user'] || (role === 'Administrator' ? 'admin@fraudshield.demo' : 'analyst@fraudshield.demo'),
      role,
    };
  }

  return { authenticated: false, userId: null, email: null, role: null };
}

export function requireRole(event, allowedRoles = ['Administrator', 'Fraud Analyst']) {
  const auth = getAuthContext(event);
  if (!auth.authenticated) {
    return {
      ok: false,
      response: jsonResponse(401, { error: 'Unauthorized: valid authentication token required.' }),
    };
  }
  if (!auth.role || !allowedRoles.includes(auth.role)) {
    return {
      ok: false,
      response: jsonResponse(403, { error: 'Forbidden: insufficient role permissions.' }),
    };
  }
  return { ok: true, auth };
}

export function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': process.env.ALLOWED_ORIGIN || '*',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Demo-Role,X-Demo-User',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,OPTIONS',
    },
    body: JSON.stringify(body),
  };
}
