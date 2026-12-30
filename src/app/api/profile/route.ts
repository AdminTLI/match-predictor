import { NextResponse, type NextRequest } from "next/server";
import { requireAuthConfig } from "@/lib/auth/config";
import {
  allowRateLimitedRequest,
  clientIpFromRequest,
} from "@/lib/auth/rate-limit";
import {
  isEnvOperatorUsername,
  loadProfileAccount,
  toPublicProfile,
  updateProfileDetails,
} from "@/lib/auth/profile";
import { requireSession } from "@/lib/auth/require-session";
import { createSessionToken, setSessionCookie } from "@/lib/auth/session";
import { tryCreateServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) {
    auth.response.headers.set("Cache-Control", "private, no-store");
    return auth.response;
  }

  const client = tryCreateServiceClient();
  if (!client) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503, headers: PRIVATE_NO_STORE }
    );
  }

  const account = await loadProfileAccount(auth.session.sub, client);
  if (!account && !isEnvOperatorUsername(auth.session.sub)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: PRIVATE_NO_STORE });
  }

  return NextResponse.json(toPublicProfile(account, auth.session.sub), {
    headers: PRIVATE_NO_STORE,
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) {
    auth.response.headers.set("Cache-Control", "private, no-store");
    return auth.response;
  }

  const ip = clientIpFromRequest(request);
  if (
    !allowRateLimitedRequest(`profile-details:${auth.session.sub}:${ip}`, {
      limit: 20,
      windowMs: 60_000,
    })
  ) {
    return NextResponse.json(
      { error: "Too many requests. Try again shortly." },
      { status: 429, headers: PRIVATE_NO_STORE }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400, headers: PRIVATE_NO_STORE });
  }

  const result = await updateProfileDetails({
    username: auth.session.sub,
    body,
    sid: auth.session.sid,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status, headers: PRIVATE_NO_STORE });
  }

  const response = NextResponse.json(
    { ok: true, profile: result.profile },
    { headers: PRIVATE_NO_STORE }
  );

  if (result.usernameChanged) {
    let config;
    try {
      config = requireAuthConfig();
    } catch {
      return NextResponse.json(
        { error: "Authentication is not configured" },
        { status: 503, headers: PRIVATE_NO_STORE }
      );
    }
    const token = await createSessionToken(
      result.profile.username,
      config.secret,
      auth.session.role,
      { version: auth.session.tv ?? null, acceptedAt: auth.session.ta ?? null },
      auth.session.sid
    );
    setSessionCookie(response, token);
  }

  return response;
}
