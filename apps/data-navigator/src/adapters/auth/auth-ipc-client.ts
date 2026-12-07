import { authClient } from "@/adapters/auth/auth-client";
import { getNextLocalMidnight } from "@/adapters/auth/session-expiry";
import type { AuthResult } from "@/adapters/desktop/bindings/AuthResult";
import type { LoginInput } from "@/adapters/desktop/bindings/LoginInput";
import type { OwnerInfo as DesktopOwnerInfo } from "@/adapters/desktop/bindings/OwnerInfo";
import type { SessionValidationResult } from "@/adapters/desktop/bindings/SessionValidationResult";
import type { SignUpInput } from "@/adapters/desktop/bindings/SignUpInput";
import { disconnectLAN } from "@/adapters/lan/lan-collab";
import { setRuntimeMode } from "@/adapters/runtime-mode";

export type { AuthResult } from "@/adapters/desktop/bindings/AuthResult";

/** Timestamps for web-fallback records: the web auth user's own, or the time of this sign-in. */
function webTimestamps(record?: { createdAt?: Date | string; updatedAt?: Date | string }) {
  const now = new Date().toISOString();
  return {
    createdAt: record?.createdAt ? new Date(record.createdAt).toISOString() : now,
    updatedAt: record?.updatedAt ? new Date(record.updatedAt).toISOString() : now,
  };
}

function isElectron(): boolean {
  return typeof window !== "undefined" && typeof window.electronAuth !== "undefined";
}

export type OwnerInfo = Pick<DesktopOwnerInfo, "exists"> &
  Partial<Omit<DesktopOwnerInfo, "exists">> & {
    /** True when the lookup itself failed, so "no owner" must not be assumed. */
    unavailable?: boolean;
    /** The underlying failure message when the lookup failed. */
    reason?: string;
  };

/**
 * Check whether an owner account is registered.
 */
export async function hasOwner(): Promise<boolean> {
  if (isElectron()) {
    return window.electronAuth.hasOwner();
  }
  // Web fallback: check via API or session
  try {
    const res = await fetch("/api/auth/owner-info", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      return Boolean(data?.exists);
    }
  } catch {
    // ignore
  }
  return false;
}

/**
 * Get the registered Admin / Owner profile info.
 */
export async function getOwnerInfo(): Promise<OwnerInfo> {
  if (isElectron()) {
    try {
      return await window.electronAuth.getOwnerInfo();
    } catch (err) {
      return {
        exists: false,
        unavailable: true,
        reason: err instanceof Error ? err.message : String(err),
      };
    }
  }
  // Web fallback: check via API route
  try {
    const res = await fetch("/api/auth/owner-info", { cache: "no-store" });
    if (res.ok) return await res.json();
  } catch {
    // fall through: the lookup failed
  }
  return { exists: false, unavailable: true };
}

/**
 * Reports why the encrypted auth store cannot be opened ("ready" or a locked reason).
 * Returns null when the desktop bridge is not available.
 */
export async function getAuthDbStatus(): Promise<string | null> {
  if (!isElectron() || !window.electronAuth.dbStatus) return null;
  try {
    return await window.electronAuth.dbStatus();
  } catch {
    return null;
  }
}

/**
 * Forgets a remembered keyring failure and asks the OS keyring again.
 * Returns the resulting auth store status, or null without a desktop bridge.
 */
export async function retryAuthKeyring(): Promise<string | null> {
  if (!isElectron() || !window.electronAuth.keyringRetry) return null;
  try {
    return await window.electronAuth.keyringRetry();
  } catch {
    return null;
  }
}

/**
 * Stores an exported auth database key after verifying it opens the database.
 */
export async function recoverAuthKey(key: string): Promise<void> {
  if (!isElectron() || !window.electronAuth.recoverKey) {
    throw new Error("Recovering the account database is only available in the desktop app.");
  }
  await window.electronAuth.recoverKey(key);
}

/**
 * Register listener for midnight session expiration.
 */
export function onSessionExpired(callback: () => void): () => void {
  if (isElectron() && window.electronAuth?.onSessionExpired) {
    return window.electronAuth.onSessionExpired(callback);
  }
  return () => {};
}

/**
 * Register listener for lock status changes.
 */
export function onLockChanged(callback: (isLocked: boolean) => void): () => void {
  if (isElectron() && window.electronAuth?.onLockChanged) {
    return window.electronAuth.onLockChanged(callback);
  }
  return () => {};
}

/**
 * Register listener for pre-midnight session expiration warning.
 */
export function onSessionExpiringSoon(
  callback: (info: { minutesRemaining: number }) => void,
): () => void {
  if (isElectron() && (window.electronAuth as any)?.onSessionExpiringSoon) {
    return (window.electronAuth as any).onSessionExpiringSoon(callback);
  }
  return () => {};
}

/**
 * Explicitly lock the application (on web, signs out so the session cookie cannot bypass lock).
 */
export async function lockApp(): Promise<void> {
  if (isElectron()) {
    await window.electronAuth.lock();
    return;
  }
  try {
    await authClient.signOut();
  } catch {
    // best-effort
  }
}

/**
 * Log in with email and password.
 * The Electron main process manages the session handle and HttpOnly cookie directly.
 * Raw bearer tokens are never exposed to or stored in the renderer.
 */
export async function login(input: LoginInput): Promise<AuthResult> {
  if (isElectron()) {
    return window.electronAuth.login(input);
  }

  // Web fallback
  const res = await authClient.signIn.email({
    email: input.email,
    password: input.password,
  });

  if (res.error) {
    throw new Error(res.error.message ?? "Invalid email or password.");
  }

  const token = res.data?.token ?? "web-session";

  return {
    user: {
      id: res.data?.user?.id ?? "user",
      name: res.data?.user?.name ?? input.email,
      email: res.data?.user?.email ?? input.email,
      emailVerified: Boolean(res.data?.user?.emailVerified),
      image: res.data?.user?.image ?? null,
      ...webTimestamps(res.data?.user),
    },
    session: {
      id: token,
      userId: res.data?.user?.id ?? "user",
      expiresAt: getNextLocalMidnight().toISOString(),
      ...webTimestamps(),
    },
  };
}

/**
 * Register the owner account (setup mode).
 */
export async function signUp(input: SignUpInput): Promise<AuthResult> {
  if (isElectron()) {
    return window.electronAuth.signUp(input);
  }

  // Web fallback
  const res = await authClient.signUp.email({
    name: input.name,
    email: input.email,
    password: input.password,
  });

  if (res.error) {
    throw new Error(res.error.message ?? "Failed to create account.");
  }

  const token = res.data?.token ?? "web-session";

  return {
    user: {
      id: res.data?.user?.id ?? "user",
      name: res.data?.user?.name ?? input.name,
      email: res.data?.user?.email ?? input.email,
      emailVerified: true,
      image: null,
      ...webTimestamps(res.data?.user),
    },
    session: {
      id: token,
      userId: res.data?.user?.id ?? "user",
      expiresAt: getNextLocalMidnight().toISOString(),
      ...webTimestamps(),
    },
  };
}

/**
 * Log out and clear session.
 */
export async function logout(): Promise<void> {
  try {
    await disconnectLAN();
    await setRuntimeMode("offline");
  } catch {
    // Best-effort: session teardown must still run if LAN/mode cleanup fails.
  }
  if (isElectron()) {
    await window.electronAuth.logout();
  } else {
    try {
      await authClient.signOut();
    } catch {
      // ignore
    }
  }
}

/**
 * Change current password.
 */
export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  if (isElectron()) {
    await window.electronAuth.changePassword({
      currentPassword: input.currentPassword,
      newPassword: input.newPassword,
    });
    return;
  }

  const res = await authClient.changePassword({
    currentPassword: input.currentPassword,
    newPassword: input.newPassword,
    revokeOtherSessions: true,
  });

  if (res?.error) {
    throw new Error(res.error.message ?? "Failed to change password.");
  }
}
