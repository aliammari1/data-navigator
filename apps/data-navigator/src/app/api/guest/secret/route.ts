import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Host signing secret is Electron-only (collabHub:getHostSecret). Never expose over HTTP. */
export async function GET() {
  return NextResponse.json({ error: "not found" }, { status: 404 });
}
