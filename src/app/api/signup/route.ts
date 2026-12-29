import { NextResponse } from "next/server";
import { allowDurableRateLimit } from "@/lib/auth/durable-rate-limit";
import { clientIpFromRequest } from "@/lib/auth/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const limited = await allowDurableRateLimit(`signup:${clientIpFromRequest(request)}`, {
    limit: 8,
    windowMs: 60_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  return NextResponse.json(
    {
      error: "Create a beta account at /beta. We will email you a link to finish registration.",
    },
    { status: 410 }
  );
}
