import express from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../../middleware/errorHandler.js';
import {
  AuthStore,
  hashPassword,
  verifyPassword,
} from '../../modules/auth/authStore.js';
import {
  createAuthMiddleware,
  SESSION_COOKIE_NAME,
} from '../../modules/auth/middleware.js';
import { createAuthRouter } from '../../modules/auth/routes.js';
import { VaultStore } from '../../modules/graph/vaultStore.js';
import { PageStore } from '../../modules/graph/pageStore.js';
import { StickyNoteStore } from '../../modules/graph/stickyNoteStore.js';
import { CreatedNoteStore } from '../../modules/notes/noteStore.js';
import { createVaultRouter } from '../../modules/documents/routes.js';
import { createNotesRouter } from '../../modules/notes/routes.js';
import { createSettingsRouter } from '../../modules/settings/routes.js';
import { RagSystem } from '../../rag/pipeline.js';
import { withTestServer } from '../helpers/testServer.js';
import { useTempWorkspace, type TempWorkspace } from '../helpers/tempWorkspace.js';

function extractCookiePair(res: Response): string {
  const raw = res.headers.get('set-cookie');
  if (!raw) throw new Error('Expected Set-Cookie header');
  return raw.split(';')[0];
}

function buildAuthTestApp(options: {
  enabled: boolean;
  sessionTtlMs?: number;
}) {
  const authStore = new AuthStore();
  const vaultStore = new VaultStore();
  const pageStore = new PageStore();
  const stickyNoteStore = new StickyNoteStore();
  const createdNoteStore = new CreatedNoteStore();
  const ragSystem = new RagSystem({
    mode: 'local',
    geminiApiKey: '',
    groqApiKey: '',
    aiProvider: 'gemini',
  });

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(
    '/api',
    createAuthRouter(authStore, {
      enabled: options.enabled,
      sessionTtlMs: options.sessionTtlMs ?? 60 * 60 * 1000,
    }),
  );
  app.use('/api', createAuthMiddleware(authStore, { enabled: options.enabled }));
  app.use(
    '/api',
    createVaultRouter(
      vaultStore,
      ragSystem,
      pageStore,
      stickyNoteStore,
      createdNoteStore,
    ),
  );
  app.use(
    '/api',
    createNotesRouter(vaultStore, pageStore, ragSystem, createdNoteStore),
  );
  app.use(
    '/api',
    createSettingsRouter(ragSystem, { geminiApiKey: '', groqApiKey: '' }),
  );
  app.use(errorHandler);
  return { app, authStore };
}

describe('auth routes and middleware', () => {
  let ws: TempWorkspace;

  beforeEach(() => {
    vi.resetModules();
    ws = useTempWorkspace('knault-auth-route-');
  });

  afterEach(() => {
    ws.restore();
  });

  it('hashes passwords with unique salts and verifies in constant time', async () => {
    const hashA = await hashPassword('secret-pass-123');
    const hashB = await hashPassword('secret-pass-123');

    expect(hashA).not.toBe(hashB);
    expect(await verifyPassword('secret-pass-123', hashA)).toBe(true);
    expect(await verifyPassword('wrong-password', hashA)).toBe(false);
    expect(await verifyPassword('secret-pass-123', 'malformed')).toBe(false);
  });

  it('keeps all routes open when ENABLE_AUTH is false', async () => {
    const { app } = buildAuthTestApp({ enabled: false });

    await withTestServer(app, async (baseUrl) => {
      const statusRes = await fetch(`${baseUrl}/api/auth/status`);
      expect(statusRes.status).toBe(200);
      expect(await statusRes.json()).toEqual({
        enabled: false,
        authenticated: false,
        user: null,
      });

      const foldersRes = await fetch(`${baseUrl}/api/folders`);
      expect(foldersRes.status).toBe(200);

      const settingsRes = await fetch(`${baseUrl}/api/settings/api-key`);
      expect(settingsRes.status).toBe(200);

      const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
      });
      expect(signupRes.status).toBe(404);

      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
      });
      expect(loginRes.status).toBe(404);
    });
  });

  it('blocks unauthenticated protected routes with 401 while keeping health and auth status public', async () => {
    const { app } = buildAuthTestApp({ enabled: true });

    await withTestServer(app, async (baseUrl) => {
      const healthRes = await fetch(`${baseUrl}/api/health`);
      expect(healthRes.status).toBe(200);

      const statusRes = await fetch(`${baseUrl}/api/auth/status`);
      expect(statusRes.status).toBe(200);
      expect(await statusRes.json()).toEqual({
        enabled: true,
        authenticated: false,
        user: null,
      });

      const foldersRes = await fetch(`${baseUrl}/api/folders`);
      expect(foldersRes.status).toBe(401);

      const createRes = await fetch(`${baseUrl}/api/folders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Private' }),
      });
      expect(createRes.status).toBe(401);

      const notesRes = await fetch(`${baseUrl}/api/notes`);
      expect(notesRes.status).toBe(401);

      const settingsRes = await fetch(`${baseUrl}/api/settings/api-key`);
      expect(settingsRes.status).toBe(401);
    });
  });

  it('supports signup, session persistence, protected access, logout, and login', async () => {
    const { app } = buildAuthTestApp({ enabled: true });

    await withTestServer(app, async (baseUrl) => {
      const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Ada Lovelace',
          email: 'ADA@example.com',
          password: 'strong-password',
        }),
      });
      expect(signupRes.status).toBe(201);
      const setCookie = signupRes.headers.get('set-cookie') ?? '';
      expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
      expect(setCookie).toContain('HttpOnly');
      const cookie = extractCookiePair(signupRes);

      const meRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Cookie: cookie },
      });
      expect(meRes.status).toBe(200);
      const meData = (await meRes.json()) as { user: { email: string; name: string } };
      expect(meData.user.email).toBe('ada@example.com');
      expect(meData.user.name).toBe('Ada Lovelace');

      const createRes = await fetch(`${baseUrl}/api/folders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({ name: 'Algorithms' }),
      });
      expect(createRes.status).toBe(201);

      const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { Cookie: cookie },
      });
      expect(logoutRes.status).toBe(200);

      const afterLogoutRes = await fetch(`${baseUrl}/api/folders`, {
        headers: { Cookie: cookie },
      });
      expect(afterLogoutRes.status).toBe(401);

      const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'ada@example.com',
          password: 'wrong-password',
        }),
      });
      expect(badLoginRes.status).toBe(401);

      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'ada@example.com',
          password: 'strong-password',
        }),
      });
      expect(loginRes.status).toBe(200);
      const nextCookie = extractCookiePair(loginRes);

      const foldersRes = await fetch(`${baseUrl}/api/folders`, {
        headers: { Cookie: nextCookie },
      });
      expect(foldersRes.status).toBe(200);
    });
  });

  it('rejects duplicate signups, short passwords, and expired sessions', async () => {
    const { app, authStore } = buildAuthTestApp({ enabled: true });

    await withTestServer(app, async (baseUrl) => {
      const shortRes = await fetch(`${baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'short@example.com', password: '123' }),
      });
      expect(shortRes.status).toBe(400);

      const firstRes = await fetch(`${baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'dup@example.com',
          password: 'valid-password',
        }),
      });
      expect(firstRes.status).toBe(201);
      const { user } = (await firstRes.json()) as { user: { id: string } };

      const dupRes = await fetch(`${baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'DUP@example.com',
          password: 'valid-password',
        }),
      });
      expect(dupRes.status).toBe(409);

      const expired = authStore.createSession(user.id, -1000);
      const expiredRes = await fetch(`${baseUrl}/api/folders`, {
        headers: { Cookie: `${SESSION_COOKIE_NAME}=${expired.token}` },
      });
      expect(expiredRes.status).toBe(401);
    });
  });
});
