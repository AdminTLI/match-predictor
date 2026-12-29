import { NextResponse } from "next/server";
import { guardProductApi } from "@/lib/auth/product-guard";
import { tryCreateServiceClient } from "@/lib/supabase";
import { SM_LEAGUE } from "@/lib/sportmonks/constants";
import { persistOddsSnapshots } from "@/lib/glpm/odds-snapshots";
import {
  isUploadBackedOddsLeague,
  snapshotsFromUploadedOdds,
} from "@/lib/value-opportunities/upload-odds-snapshots";

export const dynamic = "force-dynamic";

type UploadBody = {
  matchSmId?: number;
  leagueSmId?: number;
  homeTeam?: string;
  awayTeam?: string;
  kickoffIso?: string | null;
  bookmakerName?: string | null;
  odds?: Array<{ rowId?: string; price?: number }>;
};

/**
 * POST /api/odds/upload-snapshots
 * Persist Bookmaker HTML parse results for Ekstraklasa fixtures.
 * Re-uploads append with a new captured_at; board/autofill prefer newest.
 */
export async function POST(req: Request) {
  const auth = await guardProductApi(req, {
    route: "odds-upload-snapshots",
    limit: 20,
    windowMs: 60_000,
    feature: "allowValueBoardFull",
  });
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as UploadBody;
    const matchSmId = Number(body.matchSmId);
    const leagueSmId = Number(body.leagueSmId);
    const homeTeam = body.homeTeam?.trim() ?? "";
    const awayTeam = body.awayTeam?.trim() ?? "";
    const oddsRaw = Array.isArray(body.odds) ? body.odds : [];

    if (!Number.isFinite(matchSmId) || matchSmId <= 0) {
      return NextResponse.json({ error: "matchSmId is required" }, { status: 400 });
    }
    if (!Number.isFinite(leagueSmId) || !isUploadBackedOddsLeague(leagueSmId)) {
      return NextResponse.json(
        {
          error:
            "HTML odds persistence is only enabled for Ekstraklasa (leagueSmId 453).",
        },
        { status: 400 }
      );
    }
    if (!homeTeam || !awayTeam) {
      return NextResponse.json(
        { error: "homeTeam and awayTeam are required" },
        { status: 400 }
      );
    }

    const odds = oddsRaw
      .map((row) => ({
        rowId: typeof row.rowId === "string" ? row.rowId.trim() : "",
        price: Number(row.price),
      }))
      .filter((row) => row.rowId && Number.isFinite(row.price) && row.price > 1);

    if (!odds.length) {
      return NextResponse.json(
        { error: "odds must include at least one valid rowId/price" },
        { status: 400 }
      );
    }

    const supabase = tryCreateServiceClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Database unavailable" },
        { status: 503 }
      );
    }

    const { data: match, error: matchError } = await supabase
      .from("glpm_matches")
      .select("sm_id,league_sm_id")
      .eq("sm_id", matchSmId)
      .maybeSingle();

    if (matchError) {
      return NextResponse.json({ error: matchError.message }, { status: 500 });
    }
    if (!match) {
      return NextResponse.json(
        { error: `Unknown matchSmId ${matchSmId}` },
        { status: 404 }
      );
    }
    if (match.league_sm_id !== SM_LEAGUE.EKSTRAKLASA) {
      return NextResponse.json(
        {
          error: `Match ${matchSmId} is not Ekstraklasa (league_sm_id=${match.league_sm_id ?? "null"}).`,
        },
        { status: 400 }
      );
    }

    const rows = snapshotsFromUploadedOdds({
      matchSmId,
      leagueSmId: SM_LEAGUE.EKSTRAKLASA,
      homeTeam,
      awayTeam,
      kickoffIso: body.kickoffIso ?? null,
      odds,
    });

    const result = await persistOddsSnapshots(rows);
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    if (result.inserted > 0) {
      try {
        const { invalidateValueBoardProcessCache } = await import(
          "@/lib/value-opportunities/board-load-cached"
        );
        const { loadTopValuePicksCached, revalidateValueTopPicksCaches } =
          await import("@/lib/benchmark/top-value-picks");
        invalidateValueBoardProcessCache();

        const { syncPlatformBenchmarkPicks } = await import(
          "@/lib/benchmark/sync-qualifying-picks"
        );
        const sync = await syncPlatformBenchmarkPicks();
        if (sync.errors.length) {
          console.warn(
            "[odds/upload-snapshots] platform benchmark sync warnings:",
            sync.errors.join("; ")
          );
        }
        revalidateValueTopPicksCaches({ clearProcess: false });
        await loadTopValuePicksCached(5);
      } catch (err) {
        console.warn(
          "[odds/upload-snapshots] platform benchmark sync failed",
          err
        );
      }
    }

    return NextResponse.json({
      ok: true,
      inserted: result.inserted,
      matchSmId,
      leagueSmId: SM_LEAGUE.EKSTRAKLASA,
      bookmakerName: body.bookmakerName ?? null,
      message:
        result.inserted > 0
          ? `Saved ${result.inserted} market${result.inserted === 1 ? "" : "s"} for Value Board.`
          : "No rows saved.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload persist failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
