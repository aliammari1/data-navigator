import { toNextJsHandler } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import * as schema from "@/db/schema";
import { auth } from "@/platform/auth/auth";
import { authDb } from "@/platform/auth/auth-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handlers = toNextJsHandler(auth);

function getSessionFromCookie(cookieHeader: string | null) {
  if (!cookieHeader) return null;
  const match = cookieHeader.match(/(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=([^;]+)/);
  if (!match) return null;
  const raw = decodeURIComponent(match[1]);
  const token = raw.split(".")[0];
  if (!token) return null;

  try {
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
        return {
          session: sessionRow,
          user: userRow,
        };
      }
    }
  } catch {
    // ignore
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
      if (!body || !body.user) {
        const fallback = getSessionFromCookie(request.headers.get("cookie"));
        if (fallback) {
          return NextResponse.json(fallback, {
            status: 200,
            headers: response.headers,
          });
        }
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
