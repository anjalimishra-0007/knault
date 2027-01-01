// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthSession } from './useAuthSession';

vi.mock('../../lib/api', () => ({
  fetchAuthStatus: vi.fn(),
  loginApi: vi.fn(),
  signupApi: vi.fn(),
  logoutApi: vi.fn(),
}));

import {
  fetchAuthStatus,
  loginApi,
  logoutApi,
  signupApi,
} from '../../lib/api';

const mockedFetchAuthStatus = vi.mocked(fetchAuthStatus);
const mockedLoginApi = vi.mocked(loginApi);
const mockedSignupApi = vi.mocked(signupApi);
const mockedLogoutApi = vi.mocked(logoutApi);

const AUTH_STORAGE_KEY = 'knault_auth_user';

type SessionSnapshot = ReturnType<typeof useAuthSession>;

function Harness({ onRender }: { onRender: (session: SessionSnapshot) => void }) {
  const session = useAuthSession();
  onRender(session);
  return null;
}

describe('useAuthSession', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeAll(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockedFetchAuthStatus.mockResolvedValue({
      enabled: false,
      authenticated: false,
      user: null,
    });
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    localStorage.clear();
  });

  async function mountSession() {
    let latest!: SessionSnapshot;
    await act(async () => {
      root.render(
        <Harness
          onRender={(s) => {
            latest = s;
          }}
        />,
      );
      await Promise.resolve();
    });
    return () => latest;
  }

  it('restores a valid stored user and ignores corrupted localStorage JSON', async () => {
    localStorage.setItem(AUTH_STORAGE_KEY, '{not-json');
    const getCorrupt = await mountSession();
    expect(getCorrupt().user).toBeNull();
    expect(getCorrupt().isAuthenticated).toBe(false);

    act(() => {
      root.unmount();
    });
    root = createRoot(container);

    localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({ name: 'Ada', email: 'ada@example.com', provider: 'email' }),
    );
    const getStored = await mountSession();
    expect(getStored().user).toEqual({
      name: 'Ada',
      email: 'ada@example.com',
      provider: 'email',
    });
    expect(getStored().isAuthenticated).toBe(true);
  });

  it('handles email login, signup fallback name, Google login, and logout in local mode', async () => {
    const getSession = await mountSession();

    await act(async () => {
      await getSession().loginWithEmail('  dev@knault.app  ');
    });
    expect(getSession().user).toEqual({
      name: 'dev',
      email: 'dev@knault.app',
      provider: 'email',
    });
    expect(JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY)!)).toEqual(getSession().user);

    await act(async () => {
      await getSession().signupWithEmail('   ', '  alice@example.com ');
    });
    expect(getSession().user).toEqual({
      name: 'alice',
      email: 'alice@example.com',
      provider: 'email',
    });

    act(() => {
      getSession().setView('signup');
      getSession().loginWithGoogle();
    });
    expect(getSession().user).toEqual({
      name: 'Google User',
      email: 'user@gmail.com',
      provider: 'google',
    });

    await act(async () => {
      await getSession().logout();
    });
    expect(getSession().user).toBeNull();
    expect(getSession().view).toBe('landing');
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(getSession().isAuthenticated).toBe(false);
  });

  it('clears stale localStorage user when server auth is enabled and unauthenticated', async () => {
    localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({ name: 'Stale', email: 'stale@example.com', provider: 'email' }),
    );
    mockedFetchAuthStatus.mockResolvedValueOnce({
      enabled: true,
      authenticated: false,
      user: null,
    });

    const getSession = await mountSession();
    expect(getSession().serverAuthEnabled).toBe(true);
    expect(getSession().user).toBeNull();
    expect(getSession().isAuthenticated).toBe(false);
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it('uses server auth endpoints for signup, login, and logout when enabled', async () => {
    mockedFetchAuthStatus.mockResolvedValueOnce({
      enabled: true,
      authenticated: false,
      user: null,
    });
    mockedSignupApi.mockResolvedValueOnce({
      id: 'usr_1',
      name: 'Ada',
      email: 'ada@example.com',
      createdAt: '2027-01-01T00:00:00.000Z',
    });
    mockedLoginApi.mockResolvedValueOnce({
      id: 'usr_1',
      name: 'Ada',
      email: 'ada@example.com',
      createdAt: '2027-01-01T00:00:00.000Z',
    });
    mockedLogoutApi.mockResolvedValueOnce();

    const getSession = await mountSession();

    await act(async () => {
      await getSession().signupWithEmail('Ada', 'ada@example.com', 'password123');
    });
    expect(mockedSignupApi).toHaveBeenCalledWith({
      name: 'Ada',
      email: 'ada@example.com',
      password: 'password123',
    });
    expect(getSession().user).toEqual({
      name: 'Ada',
      email: 'ada@example.com',
      provider: 'email',
    });

    await act(async () => {
      await getSession().logout();
    });
    expect(mockedLogoutApi).toHaveBeenCalledTimes(1);
    expect(getSession().user).toBeNull();

    await act(async () => {
      await getSession().loginWithEmail('ada@example.com', 'password123');
    });
    expect(mockedLoginApi).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'password123',
    });
    expect(getSession().isAuthenticated).toBe(true);
  });
});
