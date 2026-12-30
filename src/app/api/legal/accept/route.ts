import { NextResponse, type NextRequest } from "next/server";
import { requireAuthConfig } from "@/lib/auth/config";
import { requireSession } from "@/lib/auth/require-session";
import { createSessionToken, setSessionCookie } from "@/lib/auth/session";
import {
  lookupAccountByUsername,
  markAccountLegalFlags,
  recordLegalAcceptance,
} from "@/lib/legal/acceptance";
import { clientIpFromHeaders, userAgentFromHeaders } from "@/lib/legal/request-meta";
import { TERMS_VERSION } from "@/lib/legal/versions";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  let body: { acceptTerms?: unknown; ageConfirmed?: unknown } = {};
  try {
    body = (await request.json()) as { acceptTerms?: unknown; ageConfirmed?: unknown };
  } catch {
    body = {};
  }

  if (body.ageConfirmed !== true) {
    return NextResponse.json({ error: "Please confirm you are 18 or older." }, { status: 400 });
  }
  if (body.acceptTerms !== true) {
    return NextResponse.json(
      { error: "Please agree to the current Terms of Use." },
      { status: 400 }
    );
  }

  const account = await lookupAccountByUsername(auth.session.sub);
  const recorded = await recordLegalAcceptance({
    userId: account?.id ?? null,
    username: auth.session.sub,
    email: account?.email ?? null,
    eventType: auth.session.tv ? "reaccept" : "first_login",
    ip: clientIpFromHeaders(request.headers),
    userAgent: userAgentFromHeaders(request.headers),
  });
  if (!recorded.ok) {
    return NextResponse.json({ error: recorded.error }, { status: 503 });
  }

  if (account?.id) {
    await markAccountLegalFlags(account.id);
  }

  let config;
  try {
    config = requireAuthConfig();
  } catch {
    return NextResponse.json({ error: "Authentication is not configured" }, { status: 503 });
  }

  const token = await createSessionToken(
    auth.session.sub,
    config.secret,
    auth.session.role,
    { version: TERMS_VERSION, acceptedAt: Math.floor(Date.now() / 1000) },
    auth.session.sid
  );
  const response = NextResponse.json({ ok: true });
  setSessionCookie(response, token);
  return response;
}
