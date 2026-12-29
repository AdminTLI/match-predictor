import { NextResponse } from "next/server";
import { allowDurableRateLimit, rateLimitKey } from "@/lib/auth/durable-rate-limit";
import { getAppOrigin } from "@/lib/billing/config";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

export function rejectCrossOrigin(request: Request): NextResponse | null {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  const allowed = new Set([getAppOrigin(), "http://localhost:3000"]);
  if (allowed.has(origin)) return null;
  return NextResponse.json(
    { error: "Invalid request origin." },
    { status: 403, headers: PRIVATE_NO_STORE }
  );
}

export async function limitBillingRequest(
  request: Request,
  scope: string,
  userId: string
): Promise<NextResponse | null> {
  const limited = await allowDurableRateLimit(rateLimitKey(scope, request, userId), {
    limit: 8,
    windowMs: 60_000,
  });
  if (limited.allowed) return null;
  return NextResponse.json(
    { error: "Too many requests. Try again shortly." },
    {
      status: 429,
      headers: { ...PRIVATE_NO_STORE, "Retry-After": String(limited.retryAfterSec) },
    }
  );
}
