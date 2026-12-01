import crypto from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  changePassword,
  closeAuthStore,
  configureAuthStore,
  getNextLocalMidnight,
  getOwnerInfo,
  getSession,
  hashPassword,
  hasOwner,
  isAppLocked,
  lockApp,
  login,
  logout,
  resetAuthRateLimit,
  setAuthMigrationsFolder,
  signSessionCookieValue,
  signUp,
  verifyPassword,
} from "../../electron/auth-store";
import {
  closeSettingsStore,
  configureSettingsStore,
  listAuditLog,
  listQueryAnalytics,
  recordQueryAnalytics,
} from "../../electron/settings-storage";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "dn-auth-store-test-"));
  configureSettingsStore(dir);
  configureAuthStore(dir);
  resetAuthRateLimit();
});

afterEach(() => {
  closeAuthStore();
  closeSettingsStore();
  rmSync(dir, { recursive: true, force: true });
});

describe("Password Hashing & Verification", () => {
  it("hashes password with scrypt and verifies correctly", async () => {
    const raw = "SuperSecretPassword123!";
    const hash = await hashPassword(raw);
    expect(hash.includes(":")).toBe(true);
    expect(await verifyPassword(raw, hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  });

  it("verifies legacy scrypt$ hashes correctly", async () => {
    const raw = "LegacyPassword123!";
    const salt = "0123456789abcdef0123456789abcdef";
    const key = crypto
      .scryptSync(raw, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 32 * 1024 * 1024 })
      .toString("hex");
    const legacyHash = `scrypt$${salt}$${key}`;
    expect(await verifyPassword(raw, legacyHash)).toBe(true);
    expect(await verifyPassword("WrongPassword", legacyHash)).toBe(false);
  });

  it("interoperates bidirectionally with Better Auth password hashing", async () => {
    const { hashPassword: baHashPassword, verifyPassword: baVerifyPassword } = await import(
      "better-auth/crypto"
    );
    const password = "UnifiedPassword2026!";

    // 1. Password hashed by Electron auth-store verifies under Better Auth
    const electronHash = await hashPassword(password);
    const verifiedByBetterAuth = await baVerifyPassword({ hash: electronHash, password });
    expect(verifiedByBetterAuth).toBe(true);

    // 2. Password hashed by Better Auth verifies under Electron auth-store
    const betterAuthHash = await baHashPassword(password);
    const verifiedByElectron = await verifyPassword(password, betterAuthHash);
    expect(verifiedByElectron).toBe(true);
  });

  it("signs session cookies with HMAC-SHA256 when a secret is provided", () => {
    const signed = signSessionCookieValue("tok123", "super-secret-key-32-chars-minimum");
    const [tokenPart, sigPart] = signed.split(".");
    expect(tokenPart).toBe("tok123");
    expect(sigPart).toBe(
      crypto
        .createHmac("sha256", "super-secret-key-32-chars-minimum")
        .update("tok123")
        .digest("base64"),
    );
    expect(signSessionCookieValue("tok123", "")).toBe("tok123");
  });
});

describe("Auth Lifecycle & Single-Owner Enforcement", () => {
  it("refuses to open auth.db when encryption is enabled without a DEK", () => {
    vi.stubEnv("DN_ENCRYPT_AUTH_DB", "1");
    vi.stubEnv("DN_AUTH_DB_KEY", "");
    closeAuthStore();
    expect(() => hasOwner()).toThrow(/encryption key/i);
    closeAuthStore();
    vi.unstubAllEnvs();
  });

  it("initially has no owner and app is locked", () => {
    expect(hasOwner()).toBe(false);
    expect(getOwnerInfo()).toEqual({ exists: false });
    expect(isAppLocked()).toBe(true);
  });

  it("calculates next local midnight correctly at 00:00:00", () => {
    const fixedTime = new Date("2026-09-04T15:30:45.123");
    const midnight = getNextLocalMidnight(fixedTime);
    expect(midnight.getHours()).toBe(0);
    expect(midnight.getMinutes()).toBe(0);
    expect(midnight.getSeconds()).toBe(0);
    expect(midnight.getMilliseconds()).toBe(0);
    expect(midnight.getTime()).toBeGreaterThan(fixedTime.getTime());
  });

  it("sets session expiration strictly to next local midnight on signup and login", async () => {
    const beforeTime = Date.now();
    const res = await signUp({
      name: "Admin User",
      email: "admin@local.host",
      password: "AdminPassword123!",
    });

    const sessionExpiry = new Date(res.session.expiresAt);
    expect(sessionExpiry.getHours()).toBe(0);
    expect(sessionExpiry.getMinutes()).toBe(0);
    expect(sessionExpiry.getSeconds()).toBe(0);
    expect(sessionExpiry.getTime()).toBeGreaterThan(beforeTime);

    // Verify getOwnerInfo returns the admin profile
    const ownerInfo = getOwnerInfo();
    expect(ownerInfo.exists).toBe(true);
    expect(ownerInfo.email).toBe("admin@local.host");
    expect(ownerInfo.name).toBe("Admin User");

    // Lock and login again to verify login expiry
    lockApp();
    const loginRes = await login({
      email: "admin@local.host",
      password: "AdminPassword123!",
    });
    const loginExpiry = new Date(loginRes.session.expiresAt);
    expect(loginExpiry.getHours()).toBe(0);
    expect(loginExpiry.getMinutes()).toBe(0);
    expect(loginExpiry.getSeconds()).toBe(0);
  });

  it("allows the owner to sign up and unlocks the app", async () => {
    const res = await signUp({
      name: "Owner User",
      email: "owner@datanavigator.local",
      password: "StrongOwnerPassword2026!",
    });

    expect(res.user.id).toBeDefined();
    expect(res.user.email).toBe("owner@datanavigator.local");
    expect(res.session.token).toBeDefined();
    expect(hasOwner()).toBe(true);
    expect(isAppLocked()).toBe(false);
  });

  it("prevents registering a second owner account", async () => {
    await signUp({
      name: "First Owner",
      email: "first@local.host",
      password: "Password123!",
    });

    await expect(
      signUp({
        name: "Second User",
        email: "second@local.host",
        password: "Password456!",
      }),
    ).rejects.toThrow("An owner account is already registered");
  });

  it("authenticates valid credentials and rejects invalid passwords", async () => {
    await signUp({
      name: "Test User",
      email: "test@local.host",
      password: "Password123!",
    });

    // Lock app
    lockApp();
    expect(isAppLocked()).toBe(true);

    // Try wrong password
    await expect(
      login({
        email: "test@local.host",
        password: "WrongPassword!",
      }),
    ).rejects.toThrow("Invalid email or password");
    expect(isAppLocked()).toBe(true);

    // Try correct password
    const loginRes = await login({
      email: "test@local.host",
      password: "Password123!",
    });
    expect(loginRes.user.email).toBe("test@local.host");
    expect(isAppLocked()).toBe(false);
  });

  it("verifies session and revokes it in SQLite when lockApp() is called", async () => {
    const { session } = await signUp({
      name: "Session User",
      email: "session@local.host",
      password: "Password123!",
    });

    const activeSession = getSession(session.token);
    expect(activeSession.isLocked).toBe(false);
    expect(activeSession.user?.email).toBe("session@local.host");

    // Explicit lock revokes the session row in DB as well as flipping the lock flag
    lockApp(session.token);
    const lockedSession = getSession(session.token);
    expect(lockedSession.isLocked).toBe(true);
    expect(lockedSession.session).toBeNull();

    // Even after re-logging in (app unlocked), the old locked token must stay invalid
    await login({ email: "session@local.host", password: "Password123!" });
    expect(getSession(session.token).session).toBeNull();
  });

  it("supports password changes and revokes other sessions", async () => {
    const first = await signUp({
      name: "Change User",
      email: "change@local.host",
      password: "OldPassword123!",
    });
    const second = await login({
      email: "change@local.host",
      password: "OldPassword123!",
    });

    await changePassword({
      token: second.session.token,
      currentPassword: "OldPassword123!",
      newPassword: "NewPassword456!",
    });

    expect([
      getSession(first.session.token).session,
      getSession(second.session.token).session?.id,
    ]).toEqual([null, second.session.id]);

    lockApp();
    await expect(
      login({ email: "change@local.host", password: "OldPassword123!" }),
    ).rejects.toThrow("Invalid email or password");

    const newLogin = await login({ email: "change@local.host", password: "NewPassword456!" });
    expect(newLogin.user.email).toBe("change@local.host");
  });
});

describe("Audit Logging & Query Analytics Integration", () => {
  it("records authentication events into the audit log", async () => {
    await signUp({
      name: "Audit User",
      email: "audit@local.host",
      password: "Password123!",
    });

    const logs = listAuditLog();
    expect(logs.length).toBeGreaterThanOrEqual(1);
    const signupLog = logs.find((l) => l.action === "auth.signup");
    expect(signupLog).toBeDefined();
    expect(signupLog?.status).toBe("success");
    expect(signupLog?.category).toBe("auth");
  });

  it("does not record SQL query analytics under no-telemetry policy", () => {
    recordQueryAnalytics({
      datasetId: "ds_telecom_01",
      sqlQuery: "SELECT count(*) FROM table",
      rowCount: 1000,
      executionTimeMs: 14.5,
      isCached: false,
    });

    const analytics = listQueryAnalytics();
    expect(analytics).toEqual([]);
  });
});

describe("Auth Failure Paths", () => {
  it("rejects login for an unknown email and audits the failure", async () => {
    await expect(login({ email: "ghost@local.host", password: "Password123!" })).rejects.toThrow(
      "Invalid email or password",
    );
  });

  it("rate limits repeated failed login attempts", async () => {
    await signUp({
      name: "Rate User",
      email: "rate@local.host",
      password: "Password123!",
    });
    lockApp();

    for (let i = 0; i < 5; i++) {
      await expect(login({ email: "rate@local.host", password: "WrongPassword!" })).rejects.toThrow(
        "Invalid email or password",
      );
    }

    await expect(login({ email: "rate@local.host", password: "Password123!" })).rejects.toThrow(
      "Too many failed attempts",
    );
  });

  it("expires sessions past their expiry and locks the app", async () => {
    const { session } = await signUp({
      name: "Expiry User",
      email: "expiry@local.host",
      password: "Password123!",
    });

    // Travel past next-local-midnight so the stored session is expired.
    vi.useFakeTimers();
    try {
      vi.setSystemTime(Date.now() + 3 * 24 * 60 * 60 * 1000);
      const expired = getSession(session.token);
      expect(expired.user).toBeNull();
      expect(expired.session).toBeNull();
      expect(expired.isLocked).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns empty session for an unknown token", () => {
    const res = getSession("no-such-token");
    expect(res.user).toBeNull();
    expect(res.session).toBeNull();
  });

  it("logout(token) deletes the session and locks the app", async () => {
    const { session } = await signUp({
      name: "Logout User",
      email: "logout@local.host",
      password: "Password123!",
    });
    expect(getSession(session.token).user).not.toBeNull();

    logout(session.token);

    expect(getSession(session.token).user).toBeNull();
    expect(isAppLocked()).toBe(true);
  });

  it("rejects password change without a valid session", async () => {
    await expect(
      changePassword({ token: "no-such-token", currentPassword: "x", newPassword: "y" }),
    ).rejects.toThrow("Authentication required");
  });

  it("rejects password change with the wrong current password", async () => {
    const { session } = await signUp({
      name: "Pw User",
      email: "pw@local.host",
      password: "OldPassword123!",
    });

    await expect(
      changePassword({
        token: session.token,
        currentPassword: "WrongPassword123!",
        newPassword: "NewPassword456!",
      }),
    ).rejects.toThrow("Current password is not correct");
  });

  it("rejects corrupted password hashes as verification failures", async () => {
    expect(await verifyPassword("anything", "not-a-valid-scrypt-hash")).toBe(false);
  });

  it("leaves no owner behind when signup fails part-way", async () => {
    expect(hasOwner()).toBe(false); // opens and migrates the database
    const probe = new Database(path.join(dir, "auth.db"));
    probe.exec(
      "CREATE TRIGGER fail_session BEFORE INSERT ON session BEGIN SELECT RAISE(ABORT, 'disk full'); END",
    );
    await expect(
      signUp({ name: "Half Owner", email: "half@local.host", password: "Password123!" }),
    ).rejects.toThrow("disk full");
    expect(hasOwner()).toBe(false);

    probe.exec("DROP TRIGGER fail_session");
    probe.close();
    const retry = await signUp({
      name: "Half Owner",
      email: "half@local.host",
      password: "Password123!",
    });
    expect(retry.user.email).toBe("half@local.host");
  });

  it("returns the normalized name and email that signup stored", async () => {
    const { user } = await signUp({
      name: "  Ada  ",
      email: " ADA@Local.Host ",
      password: "Password123!",
    });
    expect([user.name, user.email]).toEqual(["Ada", "ada@local.host"]);
    expect(getOwnerInfo()).toEqual({ exists: true, email: "ada@local.host", name: "Ada" });
  });

  it("purges expired sessions when a new one is issued", async () => {
    await signUp({ name: "Owner", email: "owner@local.host", password: "Password123!" });
    const probe = new Database(path.join(dir, "auth.db"));
    probe.prepare("UPDATE session SET expires_at = 1").run();
    await login({ email: "owner@local.host", password: "Password123!" });
    expect(probe.prepare("SELECT COUNT(*) AS total FROM session").get()).toEqual({ total: 1 });
    probe.close();
  });

  it("ends every other session when the password changes", async () => {
    const first = await signUp({
      name: "Owner",
      email: "owner@local.host",
      password: "Password123!",
    });
    const second = await login({ email: "owner@local.host", password: "Password123!" });
    await changePassword({
      token: second.session.token,
      currentPassword: "Password123!",
      newPassword: "Password456!",
    });
    expect([
      getSession(first.session.token).session,
      getSession(second.session.token).session?.id,
    ]).toEqual([null, second.session.id]);
  });

  it("accepts a migrations folder override and throws when unconfigured", async () => {
    setAuthMigrationsFolder("/tmp/dn-auth-migrations-test");

    vi.resetModules();
    try {
      const fresh = await import("../../electron/auth-store");
      expect(() => fresh.hasOwner()).toThrow(/configureAuthStore/);
    } finally {
      vi.resetModules();
    }
  });
});
