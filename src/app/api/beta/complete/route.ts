import { NextResponse } from "next/server";
import {
  completeBetaRegistration,
  parseCompleteRegistration,
} from "@/lib/auth/beta-completion";
import { requireAuthConfig } from "@/lib/auth/config";
import { verifyFormChallenge } from "@/lib/auth/challenge";
import { allowDurableRateLimit } from "@/lib/auth/durable-rate-limit";
import { clientIpFromRequest } from "@/lib/auth/rate-limit";
import { createSessionToken, setSessionCookie } from "@/lib/auth/session";
import { openAuthSession } from "@/lib/auth/sessions";
import { getLatestTermsAcceptance } from "@/lib/legal/acceptance";
import { userAgentFromHeaders } from "@/lib/legal/request-meta";
import { isTermsAcceptanceFresh } from "@/lib/legal/versions";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  const limited = await allowDurableRateLimit(`beta-complete:${ip}`, {
    limit: 8,
    windowMs: 60_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const challengeBody = body as { humanAck?: unknown; turnstileToken?: unknown };
  const challengeOk = await verifyFormChallenge({
    required: true,
    humanAck: challengeBody.humanAck,
    turnstileToken: challengeBody.turnstileToken,
    ip,
  });
  if (!challengeOk) {
    return NextResponse.json(
      { error: "Please confirm you are creating this account as a person." },
      { status: 401 }
    );
  }

  const parsed = parseCompleteRegistration(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const completed = await completeBetaRegistration({
    parsed: parsed.data,
    ip,
    userAgent: userAgentFromHeaders(request.headers),
  });
  if (!completed.ok) {
    return NextResponse.json({ error: completed.error }, { status: completed.status });
  }

  let config;
  try {
    config = requireAuthConfig();
  } catch {
    return NextResponse.json(
      { ok: true, signedIn: false, redirectTo: "/login" },
      { status: 200 }
    );
  }

  const opened = await openAuthSession({
    username: completed.username,
    userId: completed.userId,
    ip,
    userAgent: userAgentFromHeaders(request.headers),
  });
  if (!opened.ok) {
    return NextResponse.json(
      { ok: true, signedIn: false, redirectTo: "/login" },
      { status: 200 }
    );
  }

  const terms = await getLatestTermsAcceptance({
    userId: completed.userId,
    username: completed.username,
  });
  const accepted = isTermsAcceptanceFresh(terms?.acceptedAt);
  const token = await createSessionToken(
    completed.username,
    config.secret,
    "user",
    terms,
    opened.sid
  );
  const response = NextResponse.json({
    ok: true,
    signedIn: true,
    needsLegalAccept: !accepted,
    redirectTo: accepted ? "/home" : "/legal/accept?next=/home",
  });
  setSessionCookie(response, token);
  return response;
}
