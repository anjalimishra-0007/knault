import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import type { AuthStore } from './authStore.js';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  isSecureRequest,
  parseSessionCookie,
} from './middleware.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

function isValidEmail(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length <= 254 && EMAIL_PATTERN.test(trimmed);
}

/**
 * Creates the `/api/auth/*` router for status checks, signup, login, and logout.
 * When `options.enabled` is `false`, `signup` and `login` return `404` so local/desktop
 * mode stays zero-config without exposing unused auth mutation endpoints.
 */
export function createAuthRouter(
  authStore: AuthStore,
  options: { enabled: boolean; sessionTtlMs: number; secureCookie?: boolean },
): Router {
  const router = Router();
  const maxAgeSeconds = Math.floor(options.sessionTtlMs / 1000);
  const forceSecure = Boolean(options.secureCookie);

  router.get('/auth/status', (req: Request, res: Response) => {
    if (!options.enabled) {
      res.json({ enabled: false, authenticated: false, user: null });
      return;
    }
    const token = parseSessionCookie(req.headers.cookie);
    const user = token ? authStore.getUserBySessionToken(token) : null;
    res.json({
      enabled: true,
      authenticated: Boolean(user),
      user,
    });
  });

  router.get('/auth/me', (req: Request, res: Response) => {
    if (!options.enabled) {
      res.json({ enabled: false, user: null });
      return;
    }
    const token = parseSessionCookie(req.headers.cookie);
    const user = token ? authStore.getUserBySessionToken(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    res.json({ user });
  });

  router.post(
    '/auth/signup',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!options.enabled) {
          res.status(404).json({ error: 'Server authentication is not enabled.' });
          return;
        }

        const { name, email, password } = (req.body ?? {}) as {
          name?: unknown;
          email?: unknown;
          password?: unknown;
        };

        if (!isValidEmail(email)) {
          res.status(400).json({ error: 'Please enter a valid email address.' });
          return;
        }
        if (
          typeof password !== 'string' ||
          password.length < MIN_PASSWORD_LENGTH ||
          password.length > MAX_PASSWORD_LENGTH
        ) {
          res.status(400).json({
            error: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
          });
          return;
        }

        const user = await authStore.createUser({
          name: typeof name === 'string' ? name : undefined,
          email,
          password,
        });
        const session = authStore.createSession(user.id, options.sessionTtlMs);
        res.setHeader(
          'Set-Cookie',
          buildSessionCookie(
            session.token,
            maxAgeSeconds,
            isSecureRequest(req, forceSecure),
          ),
        );
        res.status(201).json({ user });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/auth/login',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!options.enabled) {
          res.status(404).json({ error: 'Server authentication is not enabled.' });
          return;
        }

        const { email, password } = (req.body ?? {}) as {
          email?: unknown;
          password?: unknown;
        };

        if (!isValidEmail(email)) {
          res.status(400).json({ error: 'Please enter a valid email address.' });
          return;
        }
        if (
          typeof password !== 'string' ||
          password.length === 0 ||
          password.length > MAX_PASSWORD_LENGTH
        ) {
          res.status(400).json({ error: 'Password is required.' });
          return;
        }

        const user = await authStore.verifyCredentials(email, password);
        if (!user) {
          res.status(401).json({ error: 'Invalid email or password.' });
          return;
        }

        const session = authStore.createSession(user.id, options.sessionTtlMs);
        res.setHeader(
          'Set-Cookie',
          buildSessionCookie(
            session.token,
            maxAgeSeconds,
            isSecureRequest(req, forceSecure),
          ),
        );
        res.json({ user });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/auth/logout', (req: Request, res: Response) => {
    const token = parseSessionCookie(req.headers.cookie);
    if (token) {
      authStore.deleteSession(token);
    }
    res.setHeader(
      'Set-Cookie',
      buildClearSessionCookie(isSecureRequest(req, forceSecure)),
    );
    res.json({ ok: true });
  });

  return router;
}
