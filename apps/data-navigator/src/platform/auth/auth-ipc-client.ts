"use client";

import { authClient } from "@/platform/auth/auth-client";
import { getNextLocalMidnight } from "@/platform/auth/session-expiry";
import { disconnectLAN } from "@/platform/lan/lan-collab";
import { setRuntimeMode } from "@/platform/runtime-mode";

type AuthUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  createdAt?: string;
  updatedAt?: string;
};

type AuthSession = {
  id: string;
  userId: string;
  expiresAt: string;
  createdAt?: string;
  updatedAt?: string;
};

export type AuthResult = {
  user: AuthUser;
  session: AuthSession;
};

type SessionResult = {
  user: AuthUser | null;
  session: AuthSession | null;
  isLocked: boolean;
};

function isElectron(): boolean {
  return typeof window !== "undefined" && typeof window.electronAuth !== "undefined";
}

export type OwnerInfo = {
  exists: boolean;
  email?: string;
  name?: string;
  /** True when the lookup itself failed, so "no owner" must not be assumed. */
  unavailable?: boolean;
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
    } catch {
      return { exists: false, unavailable: true };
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
export async function login(input: { email: string; password: string }): Promise<AuthResult> {
  if (isElectron()) {
    return (await window.electronAuth.login(input)) as AuthResult;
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
    },
    session: {
      id: token,
      userId: res.data?.user?.id ?? "user",
      expiresAt: getNextLocalMidnight().toISOString(),
    },
  };
}

/**
 * Register the owner account (setup mode).
 */
export async function signUp(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResult> {
  if (isElectron()) {
    return (await window.electronAuth.signUp(input)) as AuthResult;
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
    },
    session: {
      id: token,
      userId: res.data?.user?.id ?? "user",
      expiresAt: getNextLocalMidnight().toISOString(),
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
