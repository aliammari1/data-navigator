import * as schema from "@/db/schema";
import { authDb } from "@/platform/auth/auth-database";
import type { DashboardSession } from "@/platform/auth/resolve-dashboard-session";

/** First registered user is the single install owner (matches electron/auth-store). */
export function getInstallOwnerUserId(): string | null {
  try {
    const row = authDb.select({ id: schema.user.id }).from(schema.user).limit(1).get();
    return row?.id ?? null;
  } catch {
    return null;
  }
}

export function isInstallOwnerSession(session: DashboardSession): boolean {
  const ownerId = getInstallOwnerUserId();
  return ownerId !== null && session.user.id === ownerId;
}
