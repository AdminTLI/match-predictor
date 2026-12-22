import { NextResponse } from "next/server";
import { guardProductApi } from "@/lib/auth/product-guard";
import { featuresForTest } from "@/lib/billing/entitlements-pure";
import { loadValueBoardCached } from "@/lib/value-opportunities/board-load-cached";
import { redactValueBoardPayload } from "@/lib/value-opportunities/redact-board";
import { SM_LEAGUE } from "@/lib/sportmonks/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/value-board
 * ?windowHours=168&leagueSmId=&bankroll=100
 *
 * DB-only: model probs from CX history + Toto prices from glpm_odds_snapshots.
 * Does not call PropLine.
 */
export async function GET(req: Request) {
  const guard = await guardProductApi(req, {
    route: "/api/value-board",
    limit: 30,
    windowMs: 60_000,
    allowUnpaidPartial: true,
  });
  if (!guard.ok) return guard.response;

  try {
    const { searchParams } = new URL(req.url);
    const windowHoursRaw = Number(searchParams.get("windowHours") ?? "168");
    const windowHours = Number.isFinite(windowHoursRaw)
      ? Math.min(Math.max(windowHoursRaw, 6), 7 * 24)
      : 168;
    const bankrollRaw = Number(searchParams.get("bankroll") ?? "100");
    const bankroll = Number.isFinite(bankrollRaw) && bankrollRaw > 0 ? bankrollRaw : 100;
    const leagueRaw = searchParams.get("leagueSmId");
    const leagueSmId = leagueRaw != null && leagueRaw !== "" ? Number(leagueRaw) : null;

    if (
      leagueSmId != null &&
      !Object.values(SM_LEAGUE).includes(leagueSmId as (typeof SM_LEAGUE)[keyof typeof SM_LEAGUE])
    ) {
      return NextResponse.json(
        { error: "leagueSmId must be one of the supported GLPM leagues." },
        { status: 400 }
      );
    }

    const payload = await loadValueBoardCached({
      windowHours,
      bankroll,
      leagueSmId,
    });

    const features =
      guard.entitlements.effectiveTier === "free"
        ? featuresForTest("pulse")
        : guard.entitlements.features;

    return NextResponse.json(redactValueBoardPayload(payload, features), {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Value board failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
