import { NextResponse } from "next/server";
import { allowDurableRateLimit, rateLimitKey } from "@/lib/auth/durable-rate-limit";
import { requireSession } from "@/lib/auth/require-session";
import { tryCreateServiceClient } from "@/lib/supabase";
import { emptyLiveScoresBoard, loadLiveScoresBoard } from "@/lib/glpm/live-scores/load";
import { redactPublicLiveScoresBoard } from "@/lib/glpm/redact-public-board";
import { entitlementsForSession } from "@/lib/billing/session-entitlements";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Live Scores board. Anonymous callers get scores only.
 * Signed-in entitled users also receive locked pre-match markets.
 */
export async function GET(req: Request) {
  const limited = await allowDurableRateLimit(rateLimitKey("live-scores", req), {
    limit: 20,
    windowMs: 60_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  try {
    const client = tryCreateServiceClient();
    if (!client) {
      return NextResponse.json(emptyLiveScoresBoard(), {
        status: 200,
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
        },
      });
    }
    const board = await loadLiveScoresBoard(client);
    const auth = await requireSession(req);
    let includeMarkets = false;
    if (auth.ok) {
      const entitlements = await entitlementsForSession(auth.session);
      includeMarkets = Boolean(
        entitlements &&
          !entitlements.needsPayment &&
          !entitlements.needsPlanSelection &&
          entitlements.features.allowHome
      );
    }
    return NextResponse.json(includeMarkets ? board : redactPublicLiveScoresBoard(board), {
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load live scores";
    console.warn("[api/glpm/live-scores]", message);
    return NextResponse.json(emptyLiveScoresBoard(), {
      status: 200,
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
      },
    });
  }
}
