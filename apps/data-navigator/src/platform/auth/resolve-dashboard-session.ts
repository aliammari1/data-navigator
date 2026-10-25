import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { authDb } from "@/platform/auth/auth-database";

export type DashboardSessionUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type DashboardSession = {
  user: DashboardSessionUser;
  session: typeof schema.session.$inferSelect;
};

const SESSION_COOKIE_NAMES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
] as const;

/** Parse the raw session token from a better-auth-style cookie value. */
export function sessionTokenFromCookieValue(rawCookie: string | undefined): string | null {
  if (!rawCookie) return null;
  try {
    const token = decodeURIComponent(rawCookie).trim().split(".")[0];
    return token.length > 0 ? token : null;
  } catch {
    return null;
  }
}

/** Resolve a dashboard session from a persisted session token (shared by RSC layout + tests). */
export function resolveDashboardSession(token: string | null | undefined): DashboardSession | null {
  if (!token) return null;

  try {
    const sessionRow = authDb
      .select()
      .from(schema.session)
      .where(eq(schema.session.token, token))
      .get();

    if (!sessionRow || new Date(sessionRow.expiresAt).getTime() <= Date.now()) {
      return null;
    }

    const userRow = authDb
      .select()
      .from(schema.user)
      .where(eq(schema.user.id, sessionRow.userId))
      .get();

    if (!userRow) return null;

    return { user: userRow, session: sessionRow };
  } catch (err) {
    console.warn("[resolve-dashboard-session] lookup failed:", err);
    return null;
  }
}

export function readSessionTokenFromCookieStore(
  get: (name: string) => { value: string } | undefined,
): string | null {
  for (const name of SESSION_COOKIE_NAMES) {
    const raw = get(name)?.value;
    const token = sessionTokenFromCookieValue(raw);
    if (token) return token;
  }
  return null;
}
