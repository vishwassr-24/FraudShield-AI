/**
 * Lightweight Amazon Cognito client using the Cognito Identity Provider HTTP API.
 * Uses USER_PASSWORD_AUTH flow configured on FraudShieldUserPoolClient.
 */
function decodeJwtPayload(token) {
  const parts = String(token || '').split('.');
  if (parts.length < 2) return {};
  const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  return JSON.parse(atob(padded));
}

export async function signInWithCognito({ email, password }) {
  const region = import.meta.env.VITE_AWS_REGION || 'us-east-1';
  const clientId = import.meta.env.VITE_COGNITO_CLIENT_ID;

  if (!clientId) {
    throw new Error('VITE_COGNITO_CLIENT_ID is not configured.');
  }

  const response = await fetch(`https://cognito-idp.${region}.amazonaws.com/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': 'AWSCognitoIdentityProviderService.InitiateAuth',
    },
    body: JSON.stringify({
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: clientId,
      AuthParameters: {
        USERNAME: email.trim(),
        PASSWORD: password,
      },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || data.__type || 'Cognito authentication failed.');
  }

  const idToken = data?.AuthenticationResult?.IdToken;
  if (!idToken) {
    throw new Error('Cognito challenge required or IdToken missing.');
  }

  const claims = decodeJwtPayload(idToken);
  const groups = Array.isArray(claims['cognito:groups']) ? claims['cognito:groups'] : [];
  const role = groups.includes('Administrator') ? 'Administrator' : 'Fraud Analyst';

  return {
    email: claims.email || email.trim(),
    role,
    token: idToken,
    refreshToken: data?.AuthenticationResult?.RefreshToken,
    authProvider: 'Amazon Cognito',
    signedInAt: new Date().toISOString(),
  };
}
