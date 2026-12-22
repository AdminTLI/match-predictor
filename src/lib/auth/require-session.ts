import { NextResponse, type NextRequest } from "next/server";
import { getAuthConfig, SESSION_COOKIE_NAME } from "@/lib/auth/config";
import {
  verifySessionToken,
  type SessionPayload,
} from "@/lib/auth/session";
import { assertLiveSession } from "@/lib/auth/sessions";

function readSessionToken(request: NextRequest | Request): string | null {
  if ("cookies" in request && typeof request.cookies?.get === "function") {
    return request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  }

  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [rawName, ...rest] = part.trim().split("=");
    if (rawName === SESSION_COOKIE_NAME) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

export type SessionOk = { ok: true; session: SessionPayload };
export type SessionDenied = { ok: false; response: NextResponse };

export async function requireSession(
  request: NextRequest | Request
): Promise<SessionOk | SessionDenied> {
  const config = getAuthConfig();
  if (!config) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication is not configured" },
        { status: 503 }
      ),
    };
  }

  const token = readSessionToken(request);
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const session = await verifySessionToken(token, config.secret);
  if (!session || !(await assertLiveSession(session))) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  return { ok: true, session };
}

export async function requireAdmin(
  request: NextRequest | Request
): Promise<SessionOk | SessionDenied> {
  const result = await requireSession(request);
  if (!result.ok) return result;
  if (result.session.role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }
  return result;
}
