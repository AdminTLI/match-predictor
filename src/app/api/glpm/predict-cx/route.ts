import { after, NextResponse } from "next/server";
import { guardProductApi } from "@/lib/auth/product-guard";
import { allowDurableRateLimit } from "@/lib/auth/durable-rate-limit";
import { redactCxPredictPayload } from "@/lib/glpm/redact-predict";
import { tryCreateServiceClient, createServerClient } from "@/lib/supabase";
import {
  persistGlpmCxPrediction,
  runGlpmCxPredict,
} from "@/lib/glpm-cx/run-cx-predict";

export const dynamic = "force-dynamic";

function getClient() {
  return tryCreateServiceClient() ?? createServerClient();
}

export async function POST(req: Request) {
  const auth = await guardProductApi(req, {
    route: "/api/glpm/predict-cx",
    limit: 20,
    windowMs: 60_000,
    feature: "allowPredictCore",
    allowUnpaidPartial: true,
  });
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      homeTeamSmId?: number;
      awayTeamSmId?: number;
      seasonId?: number | null;
      matchSmId?: number | null;
      persist?: boolean;
      /** Persist after response (default true when persist !== false). */
      persistAsync?: boolean;
      customLineup?: {
        home?: { formation: string; players: Array<{ playerSmId: number; playerName?: string; bucket: "GK" | "DEF" | "MID" | "FWD" }> };
        away?: { formation: string; players: Array<{ playerSmId: number; playerName?: string; bucket: "GK" | "DEF" | "MID" | "FWD" }> };
      } | null;
    };

    const fixtureKey = `${body.homeTeamSmId ?? ""}:${body.awayTeamSmId ?? ""}:${body.matchSmId ?? ""}`;
    const daily = await allowDurableRateLimit(
      `predict-cx-day:${auth.session.sub}:${fixtureKey}`,
      { limit: 40, windowMs: 24 * 60 * 60_000 }
    );
    const slate = await allowDurableRateLimit(`predict-cx-slate:${auth.session.sub}`, {
      limit: 80,
      windowMs: 24 * 60 * 60_000,
    });
    if (!daily.allowed || !slate.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Try again shortly." },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.max(daily.retryAfterSec, slate.retryAfterSec)),
          },
        }
      );
    }

    const homeTeamSmId = Number(body.homeTeamSmId);
    const awayTeamSmId = Number(body.awayTeamSmId);
    if (!Number.isFinite(homeTeamSmId) || !Number.isFinite(awayTeamSmId)) {
      return NextResponse.json(
        { error: "homeTeamSmId and awayTeamSmId are required" },
        { status: 400 }
      );
    }
    if (homeTeamSmId === awayTeamSmId) {
      return NextResponse.json(
        { error: "Home and away teams must differ" },
        { status: 400 }
      );
    }

    const shouldPersist = body.persist !== false;
    const persistAsync = body.persistAsync !== false;
    const client = getClient();
    const result = await runGlpmCxPredict(client, {
      homeTeamSmId,
      awayTeamSmId,
      seasonId: body.seasonId ?? null,
      matchSmId: body.matchSmId ?? null,
      persist: shouldPersist && !persistAsync,
      customLineup: body.customLineup ?? null,
    });
    // Custom XI can change the displayed pitch only. CX lineup still uses official or predicted XI.

    if (shouldPersist && persistAsync) {
      after(async () => {
        try {
          await persistGlpmCxPrediction(getClient(), result, {
            homeTeamSmId,
            awayTeamSmId,
            seasonId: body.seasonId ?? null,
            matchSmId: body.matchSmId ?? null,
            storeUiPayload: true,
          });
        } catch (err) {
          console.warn("[glpm-cx] async persist failed", err);
        }
      });
    }

    return NextResponse.json(redactCxPredictPayload(result, auth.entitlements.features), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "GLPM-CX prediction failed";
    const status = message.includes("No GLPM rating vector") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
