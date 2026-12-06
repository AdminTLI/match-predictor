import { NextResponse } from "next/server";
import { verifyBetaCredentials } from "@/lib/auth/beta-access";
import { hasEnvOperator, requireAuthConfig } from "@/lib/auth/config";
import { verifyCredentials } from "@/lib/auth/credentials";
import {
  allowRateLimitedRequest,
  clientIpFromRequest,
} from "@/lib/auth/rate-limit";
import { createSessionToken, setSessionCookie } from "@/lib/auth/session";

export const runtime = "nodejs";

const MAX_USERNAME_LEN = 128;
const MAX_PASSWORD_LEN = 256;

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  if (!allowRateLimitedRequest(`login:min:${ip}`, { limit: 5, windowMs: 60_000 })) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Try again shortly." },
      { status: 429 }
    );
  }
  if (!allowRateLimitedRequest(`login:hour:${ip}`, { limit: 20, windowMs: 60 * 60_000 })) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Try again later." },
      { status: 429 }
    );
  }

  let body: { username?: unknown; password?: unknown; role?: unknown };
  try {
    body = (await request.json()) as {
      username?: unknown;
      password?: unknown;
      role?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  // Privilege fields from the client are ignored; role comes only from verified credentials.
  void body.role;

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

  // Optional legacy operator override from env (only when AUTH_USERNAME/PASSWORD are set).
  if (hasEnvOperator(config) && verifyCredentials(username, password)) {
    const token = await createSessionToken(config.username!, config.secret, "admin");
    const response = NextResponse.json({ ok: true });
    setSessionCookie(response, token);
    return response;
  }

  const beta = await verifyBetaCredentials(username, password);
  if (beta.ok) {
    const token = await createSessionToken(beta.username, config.secret, beta.role);
    const response = NextResponse.json({ ok: true });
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

  return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
}
