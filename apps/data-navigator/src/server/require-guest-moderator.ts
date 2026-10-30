import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  readSessionTokenFromCookieStore,
  resolveDashboardSession,
} from "@/platform/auth/resolve-dashboard-session";
import { isInstallOwnerSession } from "@/server/install-owner";

const GUEST_SESSION_COOKIE = "dn_guest_session";

/**
 * Guest join moderation (pending / approve / deny) is host-operator only.
 * Rejects guest-session cookies and unauthenticated callers before any
 * pairing state is read or mutated.
 */
export async function requireGuestModerator(): Promise<NextResponse | null> {
  const cookieStore = await cookies();
  if (cookieStore.get(GUEST_SESSION_COOKIE)?.value) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const token = readSessionTokenFromCookieStore((name) => cookieStore.get(name));
  const session = resolveDashboardSession(token);
  if (!session || !isInstallOwnerSession(session)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}
