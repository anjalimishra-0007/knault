import { useEffect, useState } from 'react';
import { ENABLE_WEB_AUTH_LANDING } from '../../config/appMode';
import {
  fetchAuthStatus,
  loginApi,
  logoutApi,
  signupApi,
} from '../../lib/api';

export interface AuthUser {
  name: string;
  email: string;
  provider: 'email' | 'google';
}

export type AuthView = 'landing' | 'login' | 'signup';

const AUTH_STORAGE_KEY = 'knault_auth_user';

function loadStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    if (parsed && typeof parsed.email === 'string') {
      return parsed;
    }
  } catch {
    // ignore invalid storage
  }
  return null;
}

/**
 * Manages authentication state for web deployments. When `ENABLE_AUTH=true` on
 * the API server, delegates signup/login/logout and session restoration to `/api/auth/*`;
 * otherwise falls back to local mock auth (disabled in Electron desktop mode).
 */
export function useAuthSession() {
  const [user, setUser] = useState<AuthUser | null>(() =>
    ENABLE_WEB_AUTH_LANDING ? loadStoredUser() : null,
  );
  const [view, setView] = useState<AuthView>('landing');
  const [serverAuthEnabled, setServerAuthEnabled] = useState(false);

  const persistUser = (nextUser: AuthUser | null) => {
    setUser(nextUser);
    try {
      if (nextUser) {
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(nextUser));
      } else {
        localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (!ENABLE_WEB_AUTH_LANDING) return;
    let cancelled = false;

    fetchAuthStatus()
      .then((res) => {
        if (cancelled) return;
        setServerAuthEnabled(res.enabled);
        if (res.enabled) {
          if (res.authenticated && res.user) {
            persistUser({
              name: res.user.name,
              email: res.user.email,
              provider: 'email',
            });
          } else {
            persistUser(null);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setServerAuthEnabled(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const loginWithEmail = async (email: string, password = '') => {
    const trimmed = email.trim();
    if (serverAuthEnabled) {
      const serverUser = await loginApi({ email: trimmed, password });
      persistUser({
        name: serverUser.name,
        email: serverUser.email,
        provider: 'email',
      });
      return;
    }

    const fallbackName = trimmed.split('@')[0] || 'User';
    persistUser({
      name: fallbackName,
      email: trimmed,
      provider: 'email',
    });
  };

  const signupWithEmail = async (
    name: string,
    email: string,
    password = '',
  ) => {
    const trimmedEmail = email.trim();
    const trimmedName = name.trim();
    if (serverAuthEnabled) {
      const serverUser = await signupApi({
        name: trimmedName || undefined,
        email: trimmedEmail,
        password,
      });
      persistUser({
        name: serverUser.name,
        email: serverUser.email,
        provider: 'email',
      });
      return;
    }

    persistUser({
      name: trimmedName || trimmedEmail.split('@')[0] || 'User',
      email: trimmedEmail,
      provider: 'email',
    });
  };

  const loginWithGoogle = () => {
    persistUser({
      name: 'Google User',
      email: 'user@gmail.com',
      provider: 'google',
    });
  };

  const logout = async () => {
    if (serverAuthEnabled) {
      await logoutApi().catch(() => {});
    }
    persistUser(null);
    setView('landing');
  };

  const isAuthenticated = !ENABLE_WEB_AUTH_LANDING || user !== null;

  return {
    user,
    view,
    setView,
    serverAuthEnabled,
    isAuthenticated,
    loginWithEmail,
    signupWithEmail,
    loginWithGoogle,
    logout,
  };
}
