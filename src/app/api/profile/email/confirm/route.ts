import { NextResponse, type NextRequest } from "next/server";
import { confirmProfileEmailChange } from "@/lib/auth/profile";
import { allowRateLimitedRequest, clientIpFromRequest } from "@/lib/auth/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!allowRateLimitedRequest(`email-confirm:${clientIpFromRequest(request)}`, { limit: 8, windowMs: 60_000 })) {
    return NextResponse.json({ error: "Too many requests. Try again shortly." }, { status: 429 });
  }
  let body: { token?: string } = {};
  try {
    body = (await request.json()) as { token?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const token = typeof body.token === "string" ? body.token : "";
  if (!token) {
    return NextResponse.json({ error: "Missing confirmation token." }, { status: 400 });
  }
  const result = await confirmProfileEmailChange(token);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true });
}
