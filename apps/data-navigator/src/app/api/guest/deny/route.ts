import { NextResponse } from "next/server";
import { denyPendingGuest } from "@/server/pending-guests";
import { requireGuestModerator } from "@/server/require-guest-moderator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await requireGuestModerator();
  if (denied) return denied;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }
  const { id } = body as { id?: unknown };
  if (typeof id !== "string") {
    return NextResponse.json({ error: "missing id" }, { status: 400 });
  }

  const updated = await denyPendingGuest(id);
  if (!updated) {
    return NextResponse.json({ error: "not found or resolved" }, { status: 410 });
  }
  return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
