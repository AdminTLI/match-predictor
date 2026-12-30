import { NextResponse } from "next/server";
import { verifyBetaCredentials } from "@/lib/auth/beta-access";
import {
  challengeRequired,
  loginFailureKey,
  noteChallengeFailure,
  verifyFormChallenge,
} from "@/lib/auth/challenge";
import { hasEnvOperator, requireAuthConfig } from "@/lib/auth/config";
import { verifyCredentials } from "@/lib/auth/credentials";
import { allowDurableRateLimit } from "@/lib/auth/durable-rate-limit";
import { clientIpFromRequest } from "@/lib/auth/rate-limit";
import { createSessionToken, setSessionCookie } from "@/lib/auth/session";
import { openAuthSession } from "@/lib/auth/sessions";
import { getLatestTermsAcceptance } from "@/lib/legal/acceptance";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import { userAgentFromHeaders } from "@/lib/legal/request-meta";
import { isTermsAcceptanceFresh } from "@/lib/legal/versions";

export const runtime = "nodejs";

const MAX_USERNAME_LEN = 128;
const MAX_PASSWORD_LEN = 256;

function denyInvalid(request: Request, extra?: Record<string, unknown>) {
  noteChallengeFailure(loginFailureKey(request));
  return NextResponse.json(
    {
      error: "Invalid username or password",
      challengeRequired: challengeRequired(loginFailureKey(request)),
      ...extra,
    },
    { status: 401 }
  );
}

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  const minuteLimit = await allowDurableRateLimit(`login:min:${ip}`, {
    limit: 5,
    windowMs: 60_000,
  });
  if (!minuteLimit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(minuteLimit.retryAfterSec) } }
    );
  }
  const hourLimit = await allowDurableRateLimit(`login:hour:${ip}`, {
    limit: 20,
    windowMs: 60 * 60_000,
  });
  if (!hourLimit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Try again later." },
      { status: 429, headers: { "Retry-After": String(hourLimit.retryAfterSec) } }
    );
  }

  let body: {
    username?: unknown;
    password?: unknown;
    role?: unknown;
    humanAck?: unknown;
    turnstileToken?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  // Privilege fields from the client are ignored; role comes only from verified credentials.
  void body.role;

  const needsChallenge = challengeRequired(loginFailureKey(request));
  const challengeOk = await verifyFormChallenge({
    required: needsChallenge,
    humanAck: body.humanAck,
    turnstileToken: body.turnstileToken,
    ip,
  });
  if (!challengeOk) {
    return NextResponse.json(
      {
        error: "Please confirm you are signing in as a person.",
        challengeRequired: true,
      },
      { status: 401 }
    );
  }

  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!username || !password) {
    return NextResponse.json({ error: "Username and password are required" }, { status: 400 });
  }
  if (username.length > MAX_USERNAME_LEN || password.length > MAX_PASSWORD_LEN) {
    return NextResponse.json({ error: "Invalid username or password" }, { status: 400 });
  }

  let config;
  try {
    config = requireAuthConfig();
  } catch {
    return NextResponse.json({ error: "Authentication is not configured" }, { status: 503 });
  }

  const userAgent = userAgentFromHeaders(request.headers);

  // Optional legacy operator override from env (only when AUTH_USERNAME/PASSWORD are set).
  if (hasEnvOperator(config) && verifyCredentials(username, password)) {
    const opened = await openAuthSession({
      username: config.username!,
      ip,
      userAgent,
    });
    if (!opened.ok) {
      return NextResponse.json({ error: opened.error }, { status: 503 });
    }
    const terms = await getLatestTermsAcceptance({ username: config.username! });
    const accepted = isTermsAcceptanceFresh(terms?.acceptedAt);
    const token = await createSessionToken(
      config.username!,
      config.secret,
      "admin",
      terms,
      opened.sid
    );
    const response = NextResponse.json({ ok: true, needsLegalAccept: !accepted });
    setSessionCookie(response, token);
    return response;
  }

  const beta = await verifyBetaCredentials(username, password);
  if (beta.ok) {
    const opened = await openAuthSession({
      username: beta.username,
      userId: beta.userId,
      ip,
      userAgent,
    });
    if (!opened.ok) {
      return NextResponse.json({ error: opened.error }, { status: 503 });
    }
    const terms = await getLatestTermsAcceptance({
      userId: beta.userId,
      username: beta.username,
    });
    const accepted = isTermsAcceptanceFresh(terms?.acceptedAt);
    const token = await createSessionToken(
      beta.username,
      config.secret,
      beta.role,
      terms,
      opened.sid
    );
    const entitlements = await getUserEntitlements(beta.userId, { role: beta.role });
    const billingRedirect = Boolean(
      entitlements?.needsPlanSelection || entitlements?.needsPayment
    );
    const response = NextResponse.json({
      ok: true,
      needsLegalAccept: !accepted,
      billingRedirect,
    });
    setSessionCookie(response, token);
    return response;
  }

  if (beta.code === "pending") {
    return NextResponse.json(
      {
        error:
          "Your beta request is still pending approval. You will be able to sign in once accepted.",
        code: "pending",
      },
      { status: 403 }
    );
  }

  if (beta.code === "rejected") {
    return NextResponse.json(
      { error: "This beta request was not approved.", code: "rejected" },
      { status: 403 }
    );
  }

  if (beta.code === "unavailable") {
    return NextResponse.json(
      { error: "Authentication database is unavailable", code: "unavailable" },
      { status: 503 }
    );
  }

  return denyInvalid(request);
}
