import { NextResponse } from "next/server";
import {
  allowRateLimitedRequest,
  clientIpFromRequest,
} from "@/lib/auth/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (
    !allowRateLimitedRequest(`signup:${clientIpFromRequest(request)}`, {
      limit: 8,
      windowMs: 60_000,
    })
  ) {
    return NextResponse.json({ error: "Too many requests. Try again shortly." }, { status: 429 });
  }

  return NextResponse.json(
    {
      error: "Create a beta account at /beta. We will email you a link to finish registration.",
    },
    { status: 410 }
  );
}
