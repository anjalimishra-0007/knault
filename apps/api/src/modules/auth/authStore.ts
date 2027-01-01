import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { readJsonFileSafe, writeJsonFileAtomic } from '../../lib/jsonFile.js';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

interface PersistedAuthData {
  users: StoredUser[];
  sessions: StoredSession[];
}

const SCRYPT_KEY_LENGTH = 64;

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, SCRYPT_KEY_LENGTH, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

/**
 * Hashes a plaintext password with a random 16-byte salt using `crypto.scrypt`.
 * Returns a `<saltHex>:<keyHex>` string suitable for storage.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scryptAsync(password, salt);
  return `${salt.toString('hex')}:${derived.toString('hex')}`;
}

/**
 * Verifies a plaintext password against a stored `<saltHex>:<keyHex>` scrypt hash
 * using constant-time comparison. Returns `false` if the hash format is invalid.
 */
export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [saltHex, keyHex] = parts;
  if (!saltHex || !keyHex) return false;

  let salt: Buffer;
  let expectedKey: Buffer;
  try {
    salt = Buffer.from(saltHex, 'hex');
    expectedKey = Buffer.from(keyHex, 'hex');
  } catch {
    return false;
  }

  if (salt.length === 0 || expectedKey.length !== SCRYPT_KEY_LENGTH) {
    return false;
  }

  const derived = await scryptAsync(password, salt);
  if (derived.length !== expectedKey.length) return false;
  return timingSafeEqual(derived, expectedKey);
}

/**
 * Computes a SHA-256 hex digest for a session token so raw bearer tokens are
 * never written to disk.
 */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

/**
 * Local JSON-backed user and session store with restrictive file permissions (`0600`).
 * Used when `ENABLE_AUTH=true` in web or Docker deployments.
 */
export class AuthStore {
  private dataFile: string;
  private data: PersistedAuthData;

  constructor(
    dataFile = path.resolve(process.cwd(), 'data', 'auth-store.json'),
  ) {
    this.dataFile = dataFile;
    this.data = this.load();
  }

  private load(): PersistedAuthData {
    const parsed = readJsonFileSafe<Partial<PersistedAuthData> | null>(
      this.dataFile,
      null,
      'AuthStore',
    );
    if (!parsed || typeof parsed !== 'object') {
      return { users: [], sessions: [] };
    }
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    };
  }

  private save(): void {
    writeJsonFileAtomic(this.dataFile, this.data, true, {
      dirMode: 0o700,
      fileMode: 0o600,
    });
  }

  normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  /**
   * Registers a new user with a unique normalized email and scrypt-hashed password.
   * Throws a `409` error if an account with the same email already exists.
   */
  async createUser(input: {
    name?: string;
    email: string;
    password: string;
  }): Promise<PublicUser> {
    const email = this.normalizeEmail(input.email);
    if (this.data.users.some((u) => u.email === email)) {
      throw Object.assign(
        new Error('An account with this email already exists.'),
        { statusCode: 409 },
      );
    }

    const fallbackName = email.split('@')[0] || 'User';
    const name = input.name?.trim() || fallbackName;
    const passwordHash = await hashPassword(input.password);
    const user: StoredUser = {
      id: `usr_${randomBytes(12).toString('hex')}`,
      name,
      email,
      passwordHash,
      createdAt: new Date().toISOString(),
    };

    this.data.users.push(user);
    this.save();
    return toPublicUser(user);
  }

  /**
   * Verifies email and password credentials, returning the public user record
   * or `null` when the account is missing or the password does not match.
   */
  async verifyCredentials(
    email: string,
    password: string,
  ): Promise<PublicUser | null> {
    const normalized = this.normalizeEmail(email);
    const user = this.data.users.find((u) => u.email === normalized);
    if (!user) return null;

    const valid = await verifyPassword(password, user.passwordHash);
    return valid ? toPublicUser(user) : null;
  }

  /**
   * Issues a new random session token for `userId`, prunes expired sessions,
   * and persists only the SHA-256 token hash.
   */
  createSession(
    userId: string,
    ttlMs: number,
  ): { token: string; expiresAt: string } {
    const now = Date.now();
    this.data.sessions = this.data.sessions.filter(
      (s) => Date.parse(s.expiresAt) > now,
    );

    const token = randomBytes(32).toString('base64url');
    const createdAt = new Date(now).toISOString();
    const expiresAt = new Date(now + ttlMs).toISOString();

    this.data.sessions.push({
      tokenHash: hashSessionToken(token),
      userId,
      createdAt,
      expiresAt,
    });
    this.save();
    return { token, expiresAt };
  }

  /**
   * Looks up a session token, pruning it if expired, and returns the associated
   * `PublicUser` or `null` if invalid/expired.
   */
  getUserBySessionToken(token: string): PublicUser | null {
    if (!token) return null;
    const tokenHash = hashSessionToken(token);
    const idx = this.data.sessions.findIndex((s) => s.tokenHash === tokenHash);
    if (idx === -1) return null;

    const session = this.data.sessions[idx];
    if (Date.parse(session.expiresAt) <= Date.now()) {
      this.data.sessions.splice(idx, 1);
      this.save();
      return null;
    }

    const user = this.data.users.find((u) => u.id === session.userId);
    return user ? toPublicUser(user) : null;
  }

  /**
   * Invalidates an active session by its raw token if present.
   */
  deleteSession(token: string): void {
    if (!token) return;
    const tokenHash = hashSessionToken(token);
    const before = this.data.sessions.length;
    this.data.sessions = this.data.sessions.filter(
      (s) => s.tokenHash !== tokenHash,
    );
    if (this.data.sessions.length !== before) {
      this.save();
    }
  }
}
