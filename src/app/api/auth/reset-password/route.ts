import { NextResponse } from "next/server";
import {
  allowRateLimitedRequest,
  clientIpFromRequest,
} from "@/lib/auth/rate-limit";
import { completePasswordReset } from "@/lib/auth/password-reset";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (
    !allowRateLimitedRequest(`reset-password:${clientIpFromRequest(request)}`, {
      limit: 8,
      windowMs: 60_000,
    })
  ) {
    return NextResponse.json({ error: "Too many requests. Try again shortly." }, { status: 429 });
  }

  let body: { token?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { token?: unknown; password?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const token = typeof body.token === "string" ? body.token : "";
  const password = typeof body.password === "string" ? body.password : "";
  const result = await completePasswordReset({ token, password });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true, redirectTo: "/login" });
}
