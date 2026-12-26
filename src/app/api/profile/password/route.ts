import { NextResponse, type NextRequest } from "next/server";
import { allowDurableRateLimit, rateLimitKey } from "@/lib/auth/durable-rate-limit";
import { changeProfilePassword } from "@/lib/auth/profile";
import { requireSession } from "@/lib/auth/require-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) {
    auth.response.headers.set("Cache-Control", "private, no-store");
    return auth.response;
  }

  const limited = await allowDurableRateLimit(
    rateLimitKey("profile-password", request, auth.session.sub),
    {
      limit: 8,
      windowMs: 60_000,
    }
  );
  if (!limited.allowed) {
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

  const result = await changeProfilePassword({
    username: auth.session.sub,
    body,
    sid: auth.session.sid,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status, headers: PRIVATE_NO_STORE });
  }

  return NextResponse.json({ ok: true, profile: result.profile }, { headers: PRIVATE_NO_STORE });
}
