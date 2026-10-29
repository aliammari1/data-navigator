import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import * as schema from "@/db/schema";
import { authDb } from "@/platform/auth/auth-database";
import {
  readSessionTokenFromCookieStore,
  resolveDashboardSession,
} from "@/platform/auth/resolve-dashboard-session";
import { isInstallOwnerSession } from "@/server/install-owner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = authDb.select().from(schema.user).limit(1).get();
    if (!user) {
      return NextResponse.json({ exists: false }, { headers: { "cache-control": "no-store" } });
    }

    const cookieStore = await cookies();
    const token = readSessionTokenFromCookieStore((name) => cookieStore.get(name));
    const session = resolveDashboardSession(token);
    if (session && isInstallOwnerSession(session)) {
      return NextResponse.json(
        {
          exists: true,
          email: user.email,
          name: user.name,
        },
        { headers: { "cache-control": "no-store" } },
      );
    }

    return NextResponse.json({ exists: true }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json(
      { exists: false, error: "Unable to read owner status" },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
}
