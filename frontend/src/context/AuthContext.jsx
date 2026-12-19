import { createContext, useContext, useMemo, useState } from 'react';
import { signInWithCognito } from '../services/cognito.js';

const STORAGE_KEY = 'fraudshield_session_v1';
const AUTH_MODE = import.meta.env.VITE_AUTH_MODE || 'demo';

const AuthContext = createContext(null);

function loadStoredSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(loadStoredSession);

  const login = async ({ email, password, role }) => {
    let nextSession;
    if (AUTH_MODE === 'cognito') {
      nextSession = await signInWithCognito({ email, password });
    } else {
      nextSession = {
        email: email.trim(),
        role,
        token: `demo-jwt-${Date.now()}`,
        authProvider: 'Demo (Cognito-Ready)',
        signedInAt: new Date().toISOString(),
      };
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSession));
    setSession(nextSession);
    return nextSession;
  };

  const logout = () => {
    localStorage.removeItem(STORAGE_KEY);
    setSession(null);
  };

  const value = useMemo(
    () => ({
      session,
      authMode: AUTH_MODE,
      isAuthenticated: Boolean(session?.token),
      isAdmin: session?.role === 'Administrator',
      login,
      logout,
    }),
    [session]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
