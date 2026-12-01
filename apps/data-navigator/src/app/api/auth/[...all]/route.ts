import { toNextJsHandler } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import * as schema from "@/db/schema";
import { auth } from "@/platform/auth/auth";
import { authDb } from "@/platform/auth/auth-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handlers = toNextJsHandler(auth);

function stripSessionToken<T extends { session?: Record<string, unknown> | null }>(payload: T): T {
  if (!payload?.session || typeof payload.session !== "object" || !("token" in payload.session)) {
    return payload;
  }
  const { token: _removed, ...safeSession } = payload.session;
  return { ...payload, session: safeSession };
}

function getSessionFromCookie(cookieHeader: string | null) {
  if (!cookieHeader) return null;
  const match = cookieHeader.match(/(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=([^;]+)/);
  if (!match) return null;

  try {
    const raw = decodeURIComponent(match[1]);
    const token = raw.split(".")[0];
    if (!token) return null;

    const sessionRow = authDb
      .select()
      .from(schema.session)
      .where(eq(schema.session.token, token))
      .get();

    if (sessionRow && new Date(sessionRow.expiresAt).getTime() > Date.now()) {
      const userRow = authDb
        .select()
        .from(schema.user)
        .where(eq(schema.user.id, sessionRow.userId))
        .get();

      if (userRow) {
        return stripSessionToken({
          session: sessionRow,
          user: userRow,
        });
      }
    }
  } catch {
    // Malformed cookie encoding or DB error -> treat as unauthenticated.
  }
  return null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const isGetSession = url.pathname.endsWith("/get-session");

  const response = await handlers.GET(request);

  if (isGetSession) {
    try {
      const clone = response.clone();
      const body = await clone.json();
      if (body?.user) {
        return NextResponse.json(stripSessionToken(body), {
          status: response.status,
          headers: response.headers,
        });
      }
      const fallback = getSessionFromCookie(request.headers.get("cookie"));
      if (fallback) {
        return NextResponse.json(fallback, {
          status: 200,
          headers: response.headers,
        });
      }
    } catch {
      // response was not JSON, ignore
    }
  }

  return response;
}

export async function POST(request: Request) {
  return handlers.POST(request);
}
