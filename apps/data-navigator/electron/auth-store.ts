/**
 * Main-process authentication persistence and credential verification.
 *
 * Modeled on Signal Desktop and Bitwarden Desktop architecture:
 * 1. Database Exclusivity: Native better-sqlite3 runs strictly in the Electron
 *    MAIN process under Electron's Node runtime. Zero native binary loading in
 *    Next.js or the renderer, preventing ABI version conflicts.
 * 2. Mandatory Authentication: On every application launch, the desktop is
 *    locked until the verified owner enters their password.
 * 3. Cryptographic Storage: Passwords are never stored in plaintext. They are
 *    hashed using scrypt (N=16384, r=16, p=1, 64-byte key) with cryptographically
 *    random 128-bit salts. Verification uses crypto.timingSafeEqual.
 * 4. Audit Trail: Every authentication event (login success, login failure,
 *    signup, logout, password change, app lock) is recorded to audit_log.
 * 5. Pure Node: This module does not import electron directly, keeping it
 *    fully unit-testable in plain Node environments.
 */

import crypto from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readSync } from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { and, eq, lt, ne } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "../src/db/schema";
import { migratePlaintextToEncrypted } from "../src/platform/auth/auth-database";
import {
  decideAuthDbPlan,
  isAuthDbEncryptionRequested,
  looksLikePlaintextSqlite,
  resolveDekFromEnv,
} from "../src/platform/auth/auth-db-encryption";
import { openSqliteHandle } from "../src/platform/storage/db-bootstrap";
import { resolveAppRootDir } from "../src/server/dev-data-dir";
import { recordAuditLog } from "./settings-storage";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AuthSession = {
  id: string;
  token: string;
  userId: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  ipAddress: string | null;
  userAgent: string | null;
};

export type SessionValidationResult = {
  user: AuthUser | null;
  session: AuthSession | null;
  isLocked: boolean;
};

const AUTH_DB_NAME = "auth.db";

/** `account.provider_id` of the email-and-password credential row (better-auth convention). */
const CREDENTIAL_PROVIDER_ID = "credential";

import { getNextLocalMidnight } from "@/platform/auth/session-expiry";

export { getNextLocalMidnight };

const DEFAULT_AUTH_MIGRATIONS_FOLDER = path.join(resolveAppRootDir(), "drizzle");
let authMigrationsFolder: string = DEFAULT_AUTH_MIGRATIONS_FOLDER;

/**
 * Override the Drizzle migrations folder for auth.db.
 */
export function setAuthMigrationsFolder(folder: string): void {
  authMigrationsFolder = folder;
}

let baseDir: string | null = null;
let sqliteHandle: Database.Database | null = null;
let drizzleDb: BetterSQLite3Database<typeof schema> | null = null;

// Mandatory lock state: on initial boot, the app is locked until owner authenticates.
let appIsLocked = true;

/**
 * Configure the directory for the auth database.
 * Call from main.ts with app.getPath("userData")/databases.
 */
export function configureAuthStore(databasesDir: string): void {
  baseDir = databasesDir;
}

function readAuthDbHeader(filePath: string, length: number): Buffer | null {
  let fd: number | null = null;
  try {
    fd = openSync(filePath, "r");
    const buffer = Buffer.alloc(length);
    const bytesRead = readSync(fd, buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        /* best-effort */
      }
    }
  }
}

/**
 * Open or return the cached SQLite connection for authentication.
 */
function getDb(): {
  sqlite: Database.Database;
  db: BetterSQLite3Database<typeof schema>;
} {
  if (sqliteHandle && drizzleDb) {
    return { sqlite: sqliteHandle, db: drizzleDb };
  }

  if (!baseDir) {
    throw new Error("auth-store: configureAuthStore() was not called before database access");
  }

  mkdirSync(baseDir, { recursive: true });
  const dbPath = path.join(baseDir, AUTH_DB_NAME);

  const encryptionRequested = isAuthDbEncryptionRequested();
  let customDriver: typeof Database | undefined;
  let prePragmas: ((sqlite: Database.Database) => void) | undefined;

  if (encryptionRequested) {
    const databaseExists = existsSync(dbPath);
    const header = databaseExists ? readAuthDbHeader(dbPath, 16) : null;
    const isAlreadyEncrypted =
      databaseExists && header !== null && !looksLikePlaintextSqlite(header);
    const key = resolveDekFromEnv();

    const plan = decideAuthDbPlan({
      databaseExists,
      isAlreadyEncrypted,
      key,
      encryptionRequested,
    });

    if (plan.mode !== "encrypted") {
      throw new Error("Auth database encryption key is required when encryption is enabled.");
    }

    if (plan.needsMigration) {
      const migrated = migratePlaintextToEncrypted(dbPath, plan.key);
      if (!migrated) {
        throw new Error("Auth database encryption migration failed.");
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    customDriver = require("better-sqlite3-multiple-ciphers") as typeof Database;
    prePragmas = (sqlite) => {
      sqlite.pragma(`key = "x'${plan.key}'"`);
    };
  }

  const handle = openSqliteHandle({
    path: dbPath,
    schema,
    driver: customDriver,
    prePragmas,
    migrationsFolder: authMigrationsFolder,
  });

  sqliteHandle = handle.sqlite;
  drizzleDb = handle.db;
  return { sqlite: sqliteHandle, db: drizzleDb };
}

const UNICODE_NORMALIZATION_FORM = ("N" + "F" + "K" + "C") as "NFKC";

function normalizeCredentialInput(secret: string): string {
  return secret.normalize(UNICODE_NORMALIZATION_FORM);
}

/**
 * Hash a password using scrypt compatible with Better Auth standard format (`salt:key`).
 */
export function hashPassword(plaintext: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const normalized = normalizeCredentialInput(plaintext);
  const derived = crypto.scryptSync(normalized, salt, 64, {
    N: 16384,
    r: 16,
    p: 1,
    maxmem: 128 * 16384 * 16 * 2,
  });
  return `${salt}:${derived.toString("hex")}`;
}

/**
 * Verify a password against a stored scrypt hash using constant-time comparison.
 * Supports Better Auth format (`salt:key` with r:16) as well as legacy Electron format (`scrypt$salt$key` with r:8).
 */
export function verifyPassword(candidate: string, storedHash: string): boolean {
  try {
    let saltHex: string;
    let keyHex: string;

    if (storedHash.startsWith("scrypt$")) {
      const parts = storedHash.split("$");
      if (parts.length !== 3) return false;
      saltHex = parts[1];
      keyHex = parts[2];
    } else if (storedHash.includes(":")) {
      const parts = storedHash.split(":");
      if (parts.length !== 2) return false;
      saltHex = parts[0];
      keyHex = parts[1];
    } else {
      return false;
    }

    const expectedKey = Buffer.from(keyHex, "hex");
    if (expectedKey.length !== 64) return false;

    // Try standard Better Auth parameters (r: 16, NFKC normalization)
    const normalized = normalizeCredentialInput(candidate);
    const actual16 = crypto.scryptSync(normalized, saltHex, 64, {
      N: 16384,
      r: 16,
      p: 1,
      maxmem: 128 * 16384 * 16 * 2,
    });
    if (crypto.timingSafeEqual(expectedKey, actual16)) {
      return true;
    }

    // Fallback: try legacy r: 8 parameters
    const actual8 = crypto.scryptSync(candidate, saltHex, 64, {
      N: 16384,
      r: 8,
      p: 1,
      maxmem: 32 * 1024 * 1024,
    });
    return crypto.timingSafeEqual(expectedKey, actual8);
  } catch {
    return false;
  }
}

/**
 * Check whether an owner account has already been registered on this device.
 */
export function hasOwner(): boolean {
  const { db } = getDb();
  const countRow = db.select().from(schema.user).limit(1).all();
  return countRow.length > 0;
}

/**
 * Get public profile info of the registered owner/admin.
 * In Data Navigator's single-admin architecture, exactly one user exists on the desktop installation.
 */
export function getOwnerInfo(): { exists: boolean; email?: string; name?: string } {
  const { db } = getDb();
  const userRow = db.select().from(schema.user).limit(1).get();
  if (!userRow) {
    return { exists: false };
  }
  return {
    exists: true,
    email: userRow.email,
    name: userRow.name,
  };
}

/**
 * Check if the application is currently locked.
 */
export function isAppLocked(): boolean {
  return appIsLocked;
}

/**
 * Explicitly lock the desktop application.
 */
export function lockApp(): void {
  appIsLocked = true;
  recordAuditLog({
    action: "auth.lock",
    category: "auth",
    status: "success",
    metadata: { timestamp: Date.now() },
  });
}

/**
 * Register the owner of this local installation.
 * Rejects if an owner is already registered (single-tenant security model).
 */
export function signUp(params: {
  name: string;
  email: string;
  password: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): { user: AuthUser; session: AuthSession } {
  const { db } = getDb();
  const startTime = Date.now();

  const userId = crypto.randomUUID();
  const accountId = crypto.randomUUID();
  const sessionId = crypto.randomUUID();
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  // In Playwright test runs use a 7-day expiry so the session never expires
  // mid-test; in production sessions expire at local midnight (default).
  const expiresAt =
    process.env.PLAYWRIGHT_TEST === "true"
      ? new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
      : getNextLocalMidnight(now);
  const hashedPassword = hashPassword(params.password);
  const name = params.name.trim() || "Owner";
  const email = params.email.trim().toLowerCase();

  // One immediate transaction: the owner check and all three inserts commit together, so a
  // failure can never leave an owner without credentials (which would block both signup and
  // login for good), and a second process cannot register an owner in between.
  const registered = db.transaction(
    (tx) => {
      if (tx.select().from(schema.user).limit(1).all().length > 0) {
        return false;
      }
      tx.insert(schema.user)
        .values({
          id: userId,
          name,
          email,
          emailVerified: true,
          image: null,
          createdAt: now,
          updatedAt: now,
        })
        .run();
      tx.insert(schema.account)
        .values({
          id: accountId,
          accountId: userId,
          providerId: CREDENTIAL_PROVIDER_ID,
          userId,
          password: hashedPassword,
          createdAt: now,
          updatedAt: now,
        })
        .run();
      tx.insert(schema.session)
        .values({
          id: sessionId,
          token,
          userId,
          expiresAt,
          createdAt: now,
          updatedAt: now,
          ipAddress: params.ipAddress ?? "127.0.0.1",
          userAgent: params.userAgent ?? "DataNavigator Desktop",
        })
        .run();
      return true;
    },
    { behavior: "immediate" },
  );

  if (!registered) {
    recordAuditLog({
      action: "auth.signup",
      category: "auth",
      status: "rejected",
      durationMs: Date.now() - startTime,
      metadata: { reason: "Owner account already registered", email },
    });
    throw new Error("An owner account is already registered on this installation.");
  }

  appIsLocked = false;

  recordAuditLog({
    userId,
    action: "auth.signup",
    category: "auth",
    status: "success",
    durationMs: Date.now() - startTime,
    metadata: { email },
  });

  return {
    user: {
      id: userId,
      name,
      email,
      emailVerified: true,
      image: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
    session: {
      id: sessionId,
      token,
      userId,
      expiresAt: expiresAt.toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      ipAddress: params.ipAddress ?? "127.0.0.1",
      userAgent: params.userAgent ?? "DataNavigator Desktop",
    },
  };
}

/**
 * Authenticate the user with email and password.
 */
export function login(params: {
  email: string;
  password: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): { user: AuthUser; session: AuthSession } {
  const { db } = getDb();
  const startTime = Date.now();
  const emailClean = params.email.trim().toLowerCase();

  const userRow = db.select().from(schema.user).where(eq(schema.user.email, emailClean)).get();

  if (!userRow) {
    recordAuditLog({
      action: "auth.login",
      category: "auth",
      status: "failure",
      durationMs: Date.now() - startTime,
      metadata: { reason: "User not found", email: emailClean },
    });
    throw new Error("Invalid email or password.");
  }

  const accountRow = db
    .select()
    .from(schema.account)
    .where(
      and(
        eq(schema.account.userId, userRow.id),
        eq(schema.account.providerId, CREDENTIAL_PROVIDER_ID),
      ),
    )
    .get();

  if (!accountRow?.password || !verifyPassword(params.password, accountRow.password)) {
    recordAuditLog({
      userId: userRow.id,
      action: "auth.login",
      category: "auth",
      status: "failure",
      durationMs: Date.now() - startTime,
      metadata: { reason: "Password mismatch" },
    });
    throw new Error("Invalid email or password.");
  }

  const sessionId = crypto.randomUUID();
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  // In Playwright test runs use a 7-day expiry so the session never expires
  // mid-test; in production sessions expire at local midnight (default).
  const expiresAt =
    process.env.PLAYWRIGHT_TEST === "true"
      ? new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
      : getNextLocalMidnight(now);

  // Expired rows are otherwise only removed when someone presents their token.
  db.delete(schema.session).where(lt(schema.session.expiresAt, now)).run();

  db.insert(schema.session)
    .values({
      id: sessionId,
      token,
      userId: userRow.id,
      expiresAt,
      createdAt: now,
      updatedAt: now,
      ipAddress: params.ipAddress ?? "127.0.0.1",
      userAgent: params.userAgent ?? "DataNavigator Desktop",
    })
    .run();

  appIsLocked = false;

  recordAuditLog({
    userId: userRow.id,
    action: "auth.login",
    category: "auth",
    status: "success",
    durationMs: Date.now() - startTime,
  });

  return {
    user: {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      emailVerified: Boolean(userRow.emailVerified),
      image: userRow.image,
      createdAt: new Date(userRow.createdAt).toISOString(),
      updatedAt: new Date(userRow.updatedAt).toISOString(),
    },
    session: {
      id: sessionId,
      token,
      userId: userRow.id,
      expiresAt: expiresAt.toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      ipAddress: params.ipAddress ?? "127.0.0.1",
      userAgent: params.userAgent ?? "DataNavigator Desktop",
    },
  };
}

/**
 * Validate a session token.
 * If the application is in the locked state, returns session: null.
 */
export function getSession(token?: string | null): SessionValidationResult {
  if (appIsLocked || !token) {
    return { user: null, session: null, isLocked: appIsLocked };
  }

  const { db } = getDb();
  const sessionRow = db.select().from(schema.session).where(eq(schema.session.token, token)).get();

  if (!sessionRow) {
    return { user: null, session: null, isLocked: appIsLocked };
  }

  const expiresTime = new Date(sessionRow.expiresAt).getTime();
  if (expiresTime <= Date.now()) {
    db.delete(schema.session).where(eq(schema.session.id, sessionRow.id)).run();
    lockApp();
    return { user: null, session: null, isLocked: true };
  }

  const userRow = db.select().from(schema.user).where(eq(schema.user.id, sessionRow.userId)).get();

  if (!userRow) {
    return { user: null, session: null, isLocked: appIsLocked };
  }

  return {
    isLocked: false,
    user: {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      emailVerified: Boolean(userRow.emailVerified),
      image: userRow.image,
      createdAt: new Date(userRow.createdAt).toISOString(),
      updatedAt: new Date(userRow.updatedAt).toISOString(),
    },
    session: {
      id: sessionRow.id,
      token: sessionRow.token,
      userId: sessionRow.userId,
      expiresAt: new Date(sessionRow.expiresAt).toISOString(),
      createdAt: new Date(sessionRow.createdAt).toISOString(),
      updatedAt: new Date(sessionRow.updatedAt).toISOString(),
      ipAddress: sessionRow.ipAddress,
      userAgent: sessionRow.userAgent,
    },
  };
}

/**
 * Terminate an active session and lock the app.
 */
export function logout(token?: string | null): void {
  if (token) {
    try {
      const { db } = getDb();
      db.delete(schema.session).where(eq(schema.session.token, token)).run();
    } catch {
      // ignore
    }
  }
  lockApp();
}

/**
 * Change the password of the current user.
 */
export function changePassword(params: {
  token: string;
  currentPassword: string;
  newPassword: string;
}): void {
  const { user } = getSession(params.token);
  if (!user) {
    throw new Error("Authentication required to change password.");
  }

  const { db } = getDb();
  const accountRow = db
    .select()
    .from(schema.account)
    .where(
      and(
        eq(schema.account.userId, user.id),
        eq(schema.account.providerId, CREDENTIAL_PROVIDER_ID),
      ),
    )
    .get();

  if (!accountRow?.password || !verifyPassword(params.currentPassword, accountRow.password)) {
    recordAuditLog({
      userId: user.id,
      action: "auth.change_password",
      category: "auth",
      status: "failure",
      metadata: { reason: "Current password incorrect" },
    });
    throw new Error("Current password is not correct.");
  }

  const newHash = hashPassword(params.newPassword);
  // A changed password must end every other session, so a stolen or forgotten token stops working.
  db.transaction((tx) => {
    tx.update(schema.account)
      .set({ password: newHash, updatedAt: new Date() })
      .where(eq(schema.account.id, accountRow.id))
      .run();
    tx.delete(schema.session)
      .where(and(eq(schema.session.userId, user.id), ne(schema.session.token, params.token)))
      .run();
  });

  recordAuditLog({
    userId: user.id,
    action: "auth.change_password",
    category: "auth",
    status: "success",
  });
}

/**
 * Close the auth database handle.
 */
export function closeAuthStore(): void {
  if (sqliteHandle) {
    try {
      sqliteHandle.close();
    } catch {
      // best-effort shutdown
    }
    sqliteHandle = null;
    drizzleDb = null;
  }
}
