import { NextResponse } from "next/server";
import { allowDurableRateLimit } from "@/lib/auth/durable-rate-limit";
import { clientIpFromRequest } from "@/lib/auth/rate-limit";
import { requestPasswordReset } from "@/lib/auth/password-reset";

export const runtime = "nodejs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  const limited = await allowDurableRateLimit(
    `forgot-password:${clientIpFromRequest(request)}`,
    { limit: 6, windowMs: 60_000 }
  );
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  let body: { email?: unknown };
  try {
    body = (await request.json()) as { email?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "A valid email is required." }, { status: 400 });
  }

  await requestPasswordReset(email);
  return NextResponse.json({
    ok: true,
    message: "If an account exists for that email, we sent a reset link.",
  });
}
