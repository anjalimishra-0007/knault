import type { Request, RequestHandler } from 'express';
import type { AuthStore, PublicUser } from './authStore.js';

export const SESSION_COOKIE_NAME = 'knault_session';

export interface AuthenticatedRequest extends Request {
  user?: PublicUser;
}

/**
 * Extracts and URL-decodes the session cookie value from a raw `Cookie` header.
 * Returns `null` if the header is missing, malformed, or lacks the session cookie.
 */
export function parseSessionCookie(cookieHeader?: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex === -1) continue;
    const key = pair.slice(0, eqIndex).trim();
    if (key !== SESSION_COOKIE_NAME) continue;
    const rawValue = pair.slice(eqIndex + 1).trim();
    if (!rawValue) return null;
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Formats an `HttpOnly` `SameSite=Lax` `Set-Cookie` header value for the session token.
 */
export function buildSessionCookie(
  token: string,
  maxAgeSeconds: number,
  secure: boolean,
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

/**
 * Formats an expired `Set-Cookie` header value to clear the session cookie on logout.
 */
export function buildClearSessionCookie(secure: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

/**
 * Determines whether the session cookie should include the `Secure` attribute
 * based on explicit config or TLS/reverse-proxy headers.
 */
export function isSecureRequest(req: Request, forceSecure: boolean): boolean {
  return (
    forceSecure ||
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https'
  );
}

/**
 * Express middleware that enforces session-cookie authentication on `/api/*` routes
 * when `options.enabled` is `true`, leaving `/api/health` and `/api/auth/*` public.
 */
export function createAuthMiddleware(
  authStore: AuthStore,
  options: { enabled: boolean },
): RequestHandler {
  return (req, res, next) => {
    if (!options.enabled) {
      next();
      return;
    }

    if (
      (req.method === 'GET' && req.path === '/health') ||
      req.path === '/auth' ||
      req.path.startsWith('/auth/')
    ) {
      next();
      return;
    }

    const token = parseSessionCookie(req.headers.cookie);
    const user = token ? authStore.getUserBySessionToken(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    (req as AuthenticatedRequest).user = user;
    next();
  };
}
