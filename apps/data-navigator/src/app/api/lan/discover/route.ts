import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  readSessionTokenFromCookieStore,
  resolveDashboardSession,
} from "@/platform/auth/resolve-dashboard-session";
import { fetchLanStatusFromSidecar } from "@/platform/lan/fetch-lan-status";
import { isInstallOwnerSession } from "@/server/install-owner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = readSessionTokenFromCookieStore((name) => cookieStore.get(name));
    const session = resolveDashboardSession(token);
    if (!session || !isInstallOwnerSession(session)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await request.json()) as { baseUrl?: unknown };
    if (typeof body.baseUrl !== "string" || !body.baseUrl.trim()) {
      return NextResponse.json({ error: "baseUrl is required" }, { status: 400 });
    }

    const payload = await fetchLanStatusFromSidecar(body.baseUrl.trim());
    return NextResponse.json(payload, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "LAN discovery failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
