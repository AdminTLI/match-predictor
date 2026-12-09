/**
 * Retrospective fill of platform_benchmark_picks for finished matches.
 * Live sync only sees upcoming fixtures; without this the compare strip stays
 * empty after launch even when portfolio already has settled bets.
 */

import { PLATFORM_BENCHMARK_STAKE_EUROS } from "@/lib/benchmark/constants";
import { benchmarkServiceClient } from "@/lib/benchmark/db";
import { qualifiesForPlatformBenchmark } from "@/lib/benchmark/qualify";
import { fairOddsFromProb } from "@/lib/glpm/hub-prediction-map";
import { loadGlpmCalibrationConfig } from "@/lib/glpm/glpm-calibration-config";
import {
  positionPnl,
  settleValueBoardRow,
} from "@/lib/portfolio/settle-value-board-row";
import { PROPLINE_BOOK_TOTO } from "@/lib/propline/config";
import { loadLatestTotoPricesForMatches } from "@/lib/propline/snapshots";
import {
  DEFAULT_GLPM_LEAGUE_IDS,
  DEFAULT_GLPM_SEASON_IDS_2026_27,
  SM_SEASON_2025_26,
  chunkIds,
} from "@/lib/sportmonks/constants";
import { buildValueBoardCandidates } from "@/lib/value-opportunities/board-load";
import {
  lookupConfidence,
  valueRowIdToMarketKey,
  type ConfidenceLayerConfig,
} from "@/lib/value-opportunities/confidence-layer";
import { computeOvrSafety } from "@/lib/value-opportunities/ovr-safety";
import { computeReliabilityScore } from "@/lib/value-opportunities/score-v2";

export type BackfillPlatformBenchmarkResult = {
  matchesScanned: number;
  qualifying: number;
  upserted: number;
  errors: string[];
};

type FinishedMatch = {
  sm_id: number;
  home_team_sm_id: number;
  away_team_sm_id: number;
  kickoff_at: string | null;
  match_date: string | null;
  league_sm_id: number | null;
  season_id: number | null;
  home_score: number;
  away_score: number;
  status: string | null;
};

type CxRow = {
  match_sm_id: number;
  home_win_pct: number | null;
  draw_pct: number | null;
  away_win_pct: number | null;
  btts_yes_pct: number | null;
  btts_no_pct: number | null;
  over_under: Record<string, { over?: number; under?: number }> | null;
  score_matrix: number[][] | null;
  executed_at: string | null;
};

const BACKFILL_SEASON_IDS = [
  ...DEFAULT_GLPM_SEASON_IDS_2026_27,
  ...Object.values(SM_SEASON_2025_26),
];

/** Prefer last CX lock at or before kickoff; else earliest available. */
function pickCxForMatch(
  rows: CxRow[],
  kickoffAt: string | null
): CxRow | null {
  if (!rows.length) return null;
  const sorted = [...rows].sort((a, b) =>
    String(a.executed_at ?? "").localeCompare(String(b.executed_at ?? ""))
  );
  if (kickoffAt) {
    const pre = sorted.filter(
      (r) => r.executed_at && r.executed_at <= kickoffAt
    );
    if (pre.length) return pre[pre.length - 1]!;
  }
  return sorted[0] ?? null;
}

/**
 * Rebuild qualifying settled platform picks for finished matches in lookbackDays.
 */
export async function backfillSettledPlatformBenchmarkPicks(opts?: {
  lookbackDays?: number;
  limitMatches?: number;
}): Promise<BackfillPlatformBenchmarkResult> {
  const client = benchmarkServiceClient();
  if (!client) {
    return {
      matchesScanned: 0,
      qualifying: 0,
      upserted: 0,
      errors: ["no service client"],
    };
  }

  const lookbackDays = opts?.lookbackDays ?? 30;
  const limitMatches = opts?.limitMatches ?? 400;
  const from = new Date(
    Date.now() - lookbackDays * 24 * 60 * 60 * 1000
  ).toISOString();

  const { data: matchRows, error: matchError } = await client
    .from("glpm_matches")
    .select(
      "sm_id,home_team_sm_id,away_team_sm_id,kickoff_at,match_date,league_sm_id,season_id,home_score,away_score,status"
    )
    .in("season_id", BACKFILL_SEASON_IDS)
    .in("league_sm_id", DEFAULT_GLPM_LEAGUE_IDS)
    .not("home_score", "is", null)
    .not("away_score", "is", null)
    .gte("kickoff_at", from)
    .order("kickoff_at", { ascending: false })
    .limit(limitMatches);

  if (matchError) {
    return {
      matchesScanned: 0,
      qualifying: 0,
      upserted: 0,
      errors: [matchError.message],
    };
  }

  const matches = ((matchRows ?? []) as FinishedMatch[]).filter(
    (m) =>
      Number.isFinite(m.home_score) &&
      Number.isFinite(m.away_score) &&
      m.home_score >= 0 &&
      m.away_score >= 0
  );
  if (!matches.length) {
    return { matchesScanned: 0, qualifying: 0, upserted: 0, errors: [] };
  }

  const matchIds = matches.map((m) => m.sm_id);
  const teamIds = [
    ...new Set(matches.flatMap((m) => [m.home_team_sm_id, m.away_team_sm_id])),
  ];
  const leagueIds = [
    ...new Set(
      matches
        .map((m) => m.league_sm_id)
        .filter((id): id is number => id != null)
    ),
  ];

  // Chunk CX reads so PostgREST row caps do not drop predictions.
  const cxChunks = chunkIds(matchIds, 40);
  const cxSettled: CxRow[] = [];
  for (const chunk of cxChunks) {
    const { data, error } = await client
      .from("glpm_cx_prediction_history")
      .select(
        "match_sm_id,home_win_pct,draw_pct,away_win_pct,btts_yes_pct,btts_no_pct,over_under,score_matrix,executed_at"
      )
      .in("match_sm_id", chunk)
      .order("executed_at", { ascending: false })
      .limit(chunk.length * 6);
    if (error) {
      return {
        matchesScanned: matches.length,
        qualifying: 0,
        upserted: 0,
        errors: [error.message],
      };
    }
    cxSettled.push(...((data ?? []) as CxRow[]));
  }

  const [{ data: teams }, latestOdds, confEntries] = await Promise.all([
    client.from("glpm_teams").select("sm_id,name").in("sm_id", teamIds),
    // Same selection-keyed board odds path as /value (Toto + Pinnacle fill + upload).
    loadLatestTotoPricesForMatches(matchIds),
    Promise.all(
      leagueIds.map(async (id) => {
        const cal = await loadGlpmCalibrationConfig(id);
        return [id, cal.confidenceLayer] as const;
      })
    ),
  ]);

  const teamName = new Map<number, string>(
    ((teams ?? []) as Array<{ sm_id: number; name: string }>).map((t) => [
      t.sm_id,
      t.name,
    ])
  );
  const confidenceByLeague = new Map<number, ConfidenceLayerConfig>(
    confEntries
  );

  const cxByMatch = new Map<number, CxRow[]>();
  for (const row of cxSettled) {
    if (row.match_sm_id == null) continue;
    const list = cxByMatch.get(row.match_sm_id) ?? [];
    list.push(row);
    cxByMatch.set(row.match_sm_id, list);
  }

  const now = new Date().toISOString();
  const inserts: Record<string, unknown>[] = [];

  for (const match of matches) {
    const cx = pickCxForMatch(cxByMatch.get(match.sm_id) ?? [], match.kickoff_at);
    if (!cx?.score_matrix?.length) continue;

    const leagueSmId = match.league_sm_id ?? 0;
    const homeTeam = teamName.get(match.home_team_sm_id) ?? "Home";
    const awayTeam = teamName.get(match.away_team_sm_id) ?? "Away";
    const layer = confidenceByLeague.get(leagueSmId) ?? null;
    const bookBySel = latestOdds.get(match.sm_id) ?? {};

    const cands = buildValueBoardCandidates({
      homeWin: Number(cx.home_win_pct),
      draw: Number(cx.draw_pct),
      awayWin: Number(cx.away_win_pct),
      bttsYes: Number(cx.btts_yes_pct),
      bttsNo: Number(cx.btts_no_pct),
      overUnder: (cx.over_under ?? {}) as Record<
        string,
        { over?: number; under?: number }
      >,
      scoreMatrix: cx.score_matrix as number[][],
      homeLabel: homeTeam,
      awayLabel: awayTeam,
    });

    const status = (match.status ?? "").toLowerCase();
    const isVoid =
      status.includes("postpon") ||
      status.includes("cancel") ||
      status.includes("abandon");

    for (const cand of cands) {
      const book = bookBySel[cand.id];
      const bookOdds = book?.decimal_odds ?? null;
      if (bookOdds == null || !Number.isFinite(bookOdds) || bookOdds <= 1) {
        continue;
      }

      const marketKey = valueRowIdToMarketKey(cand.id);
      const confidence =
        marketKey && layer
          ? lookupConfidence(marketKey, cand.modelProb, layer)
          : null;
      const { ovrScore } = computeOvrSafety({
        modelProb: cand.modelProb,
        bookOdds,
      });
      const reliabilityScore = confidence
        ? computeReliabilityScore(confidence).reliabilityScore
        : 0;

      if (
        !qualifiesForPlatformBenchmark({
          ovrScore,
          reliabilityScore,
          bookOdds,
        })
      ) {
        continue;
      }

      let hit: boolean | null = null;
      let pnl: number | null = 0;
      let rowStatus: "settled" | "void" = "settled";

      if (isVoid) {
        rowStatus = "void";
        hit = null;
        pnl = 0;
      } else {
        const settled = settleValueBoardRow(
          cand.id,
          match.home_score,
          match.away_score
        );
        if (!settled) continue;
        hit = settled.hit;
        pnl = positionPnl(settled.hit, PLATFORM_BENCHMARK_STAKE_EUROS, bookOdds);
      }

      inserts.push({
        match_sm_id: match.sm_id,
        league_sm_id: leagueSmId || null,
        home_team_name: homeTeam,
        away_team_name: awayTeam,
        kickoff_at: match.kickoff_at,
        row_id: cand.id,
        market_label: cand.market,
        family: cand.family,
        market_key: marketKey,
        bookmaker_key: book?.book ?? PROPLINE_BOOK_TOTO,
        book_odds: bookOdds,
        stake: PLATFORM_BENCHMARK_STAKE_EUROS,
        model_prob: cand.modelProb,
        fair_odds: fairOddsFromProb(cand.modelProb),
        ovr_score: ovrScore!,
        reliability_score: reliabilityScore,
        qualified_at: match.kickoff_at ?? now,
        status: rowStatus,
        home_score: match.home_score,
        away_score: match.away_score,
        hit,
        pnl,
        settled_at: match.kickoff_at ?? now,
        source: "glpm-backfill",
        created_at: now,
        updated_at: now,
      });
    }
  }

  if (!inserts.length) {
    return {
      matchesScanned: matches.length,
      qualifying: 0,
      upserted: 0,
      errors: [],
    };
  }

  // Append-only: do not overwrite frozen live-synced rows; still inserts missing ones.
  const { data, error } = await client
    .from("platform_benchmark_picks")
    .upsert(inserts, {
      onConflict: "match_sm_id,row_id",
      ignoreDuplicates: true,
    })
    .select("id");

  if (error) {
    return {
      matchesScanned: matches.length,
      qualifying: inserts.length,
      upserted: 0,
      errors: [error.message],
    };
  }

  return {
    matchesScanned: matches.length,
    qualifying: inserts.length,
    upserted: (data ?? []).length,
    errors: [],
  };
}

/** True when the platform ledger has no rows at all (fresh deploy). */
export async function platformBenchmarkLedgerIsEmpty(): Promise<boolean> {
  const client = benchmarkServiceClient();
  if (!client) return true;
  const { count, error } = await client
    .from("platform_benchmark_picks")
    .select("id", { count: "exact", head: true });
  if (error) return true;
  return (count ?? 0) === 0;
}
