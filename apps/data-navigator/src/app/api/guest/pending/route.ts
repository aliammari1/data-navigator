import { NextResponse } from "next/server";
import { listPendingGuests } from "@/server/pending-guests";
import { requireGuestModerator } from "@/server/require-guest-moderator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireGuestModerator();
  if (denied) return denied;

  const guestList = await listPendingGuests();
  const guests = guestList.map((g) => ({
    id: g.id,
    name: g.name,
    role: g.role,
    requestedAt: g.requestedAt,
  }));
  return NextResponse.json({ guests }, { headers: { "cache-control": "no-store" } });
}
