/**
 * Catch open platform picks that qualified on earlier odds snapshots but no
 * longer clear OVR/Reliability on today's board (odds moved overnight).
 *
 * For each upcoming fixture, walk historical book prices; the first capture
 * that would have qualified is frozen into the ledger (append-only).
 */

import { PLATFORM_BENCHMARK_STAKE_EUROS } from "@/lib/benchmark/constants";
import { benchmarkServiceClient } from "@/lib/benchmark/db";
import { qualifiesForPlatformBenchmark } from "@/lib/benchmark/qualify";
import { fairOddsFromProb } from "@/lib/glpm/hub-prediction-map";
import { loadGlpmCalibrationConfig } from "@/lib/glpm/glpm-calibration-config";
import { isNonPlayableFixture } from "@/lib/glpm/sportmonks/fixtureSchedule";
import { PROPLINE_BOOK_TOTO, PROPLINE_LOOKAHEAD_HOURS } from "@/lib/propline/config";
import {
  DEFAULT_GLPM_LEAGUE_IDS,
  DEFAULT_GLPM_SEASON_IDS_2026_27,
  chunkIds,
} from "@/lib/sportmonks/constants";
import { buildValueBoardCandidates } from "@/lib/value-opportunities/board-load";
import {
  lookupConfidence,
  valueRowIdToMarketKey,
  type ConfidenceLayerConfig,
} from "@/lib/value-opportunities/confidence-layer";
import { isPreferredBookForSelection } from "@/lib/value-opportunities/odds-join";
import { computeOvrSafety } from "@/lib/value-opportunities/ovr-safety";
import { computeReliabilityScore } from "@/lib/value-opportunities/score-v2";

export type SyncOpenFromHistoryResult = {
  matchesScanned: number;
  qualifying: number;
  inserted: number;
  errors: string[];
};

type UpcomingMatch = {
  sm_id: number;
  home_team_sm_id: number;
  away_team_sm_id: number;
  kickoff_at: string | null;
  league_sm_id: number | null;
  season_id: number | null;
  status: string | null;
  state_id: number | null;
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

type OddsSnap = {
  match_sm_id: number;
  selection: string;
  decimal_odds: number;
  captured_at: string;
  book: string;
};

type OddsSample = { odds: number; capturedAt: string; book: string };

const HISTORY_LOOKBACK_MS = 14 * 24 * 60 * 60 * 1000;
const VALUE_BOARD_MATCH_LIMIT = 250;

function bookRank(selection: string, book: string): number {
  const b = book.toLowerCase();
  if (b === PROPLINE_BOOK_TOTO) return 3;
  if (b === "unibet_nl" || b === "upload") return 2;
  if (b === "pinnacle") return 1;
  return 0;
}

/**
 * For each match × selection, preferred-book odds samples ordered by capture time.
 */
function buildOddsTimeline(snaps: OddsSnap[]): Map<string, OddsSample[]> {
  const bySel = new Map<
    string,
    Map<string, OddsSample & { rank: number }>
  >();

  for (const snap of snaps) {
    if (!snap.selection) continue;
    if (!isPreferredBookForSelection(snap.selection, snap.book)) continue;
    const odds = Number(snap.decimal_odds);
    if (!Number.isFinite(odds) || odds <= 1) continue;
    const capturedAt = String(snap.captured_at ?? "");
    if (!capturedAt) continue;

    const selKey = `${snap.match_sm_id}|${snap.selection}`;
    const minute = capturedAt.slice(0, 16);
    const rank = bookRank(snap.selection, snap.book);
    const minuteMap = bySel.get(selKey) ?? new Map();
    const prev = minuteMap.get(minute);
    if (!prev || rank > prev.rank) {
      minuteMap.set(minute, { odds, capturedAt, book: snap.book, rank });
    }
    bySel.set(selKey, minuteMap);
  }

  const timeline = new Map<string, OddsSample[]>();
  for (const [selKey, minuteMap] of bySel) {
    const samples = [...minuteMap.values()]
      .map(({ odds, capturedAt, book }) => ({ odds, capturedAt, book }))
      .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
    timeline.set(selKey, samples);
  }
  return timeline;
}

export async function syncOpenPlatformPicksFromOddsHistory(): Promise<SyncOpenFromHistoryResult> {
  const client = benchmarkServiceClient();
  if (!client) {
    return {
      matchesScanned: 0,
      qualifying: 0,
      inserted: 0,
      errors: ["no service client"],
    };
  }

  const now = new Date();
  const to = new Date(now.getTime() + PROPLINE_LOOKAHEAD_HOURS * 3_600_000);
  const capturedAfter = new Date(now.getTime() - HISTORY_LOOKBACK_MS).toISOString();

  const { data: matchRows, error: matchError } = await client
    .from("glpm_matches")
    .select(
      "sm_id,home_team_sm_id,away_team_sm_id,kickoff_at,league_sm_id,season_id,status,state_id"
    )
    .in("season_id", DEFAULT_GLPM_SEASON_IDS_2026_27)
    .in("league_sm_id", DEFAULT_GLPM_LEAGUE_IDS)
    .or("home_score.is.null,away_score.is.null")
    .gte("kickoff_at", now.toISOString())
    .lte("kickoff_at", to.toISOString())
    .order("kickoff_at", { ascending: true })
    .limit(VALUE_BOARD_MATCH_LIMIT);

  if (matchError) {
    return {
      matchesScanned: 0,
      qualifying: 0,
      inserted: 0,
      errors: [matchError.message],
    };
  }

  const matches = ((matchRows ?? []) as UpcomingMatch[]).filter(
    (m) =>
      !isNonPlayableFixture({
        id: m.sm_id,
        stateId: m.state_id,
        stateName: m.status,
      })
  );
  if (!matches.length) {
    return { matchesScanned: 0, qualifying: 0, inserted: 0, errors: [] };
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

  const cxChunks = chunkIds(matchIds, 40);
  const cxRows: CxRow[] = [];
  for (const chunk of cxChunks) {
    const { data, error } = await client
      .from("glpm_cx_prediction_history")
      .select(
        "match_sm_id,home_win_pct,draw_pct,away_win_pct,btts_yes_pct,btts_no_pct,over_under,score_matrix,executed_at"
      )
      .in("match_sm_id", chunk)
      .order("executed_at", { ascending: false })
      .limit(chunk.length * 4);
    if (error) {
      return {
        matchesScanned: matches.length,
        qualifying: 0,
        inserted: 0,
        errors: [error.message],
      };
    }
    cxRows.push(...((data ?? []) as CxRow[]));
  }

  const oddsChunks = chunkIds(matchIds, 20);
  const oddsSnaps: OddsSnap[] = [];
  for (const chunk of oddsChunks) {
    const { data, error } = await client
      .from("glpm_odds_snapshots")
      .select("match_sm_id,selection,decimal_odds,captured_at,book")
      .in("match_sm_id", chunk)
      .gte("captured_at", capturedAfter)
      .order("captured_at", { ascending: true })
      .limit(Math.min(chunk.length * 400, 8000));
    if (error) {
      return {
        matchesScanned: matches.length,
        qualifying: 0,
        inserted: 0,
        errors: [error.message],
      };
    }
    for (const row of data ?? []) {
      if (row.match_sm_id == null) continue;
      oddsSnaps.push({
        match_sm_id: Number(row.match_sm_id),
        selection: String(row.selection ?? ""),
        decimal_odds: Number(row.decimal_odds),
        captured_at: String(row.captured_at ?? ""),
        book: String(row.book ?? ""),
      });
    }
  }

  const [{ data: teams }, confEntries] = await Promise.all([
    client.from("glpm_teams").select("sm_id,name").in("sm_id", teamIds),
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

  const latestCx = new Map<number, CxRow>();
  for (const row of cxRows) {
    if (row.match_sm_id == null) continue;
    if (latestCx.has(row.match_sm_id)) continue;
    latestCx.set(row.match_sm_id, row);
  }

  const timeline = buildOddsTimeline(oddsSnaps);
  const nowIso = now.toISOString();
  const inserts: Record<string, unknown>[] = [];

  for (const match of matches) {
    const cx = latestCx.get(match.sm_id);
    if (!cx?.score_matrix?.length) continue;

    const leagueSmId = match.league_sm_id ?? 0;
    const homeTeam = teamName.get(match.home_team_sm_id) ?? "Home";
    const awayTeam = teamName.get(match.away_team_sm_id) ?? "Away";
    const layer = confidenceByLeague.get(leagueSmId) ?? null;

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

    for (const cand of cands) {
      const samples = timeline.get(`${match.sm_id}|${cand.id}`);
      if (!samples?.length) continue;

      const marketKey = valueRowIdToMarketKey(cand.id);
      const confidence =
        marketKey && layer
          ? lookupConfidence(marketKey, cand.modelProb, layer)
          : null;
      const reliabilityScore = confidence
        ? computeReliabilityScore(confidence).reliabilityScore
        : 0;

      // First historical price that would have cleared the platform gate.
      let chosen: OddsSample | null = null;
      let chosenOvr: number | null = null;
      for (const sample of samples) {
        if (match.kickoff_at && sample.capturedAt > match.kickoff_at) continue;
        const { ovrScore } = computeOvrSafety({
          modelProb: cand.modelProb,
          bookOdds: sample.odds,
        });
        if (
          qualifiesForPlatformBenchmark({
            ovrScore,
            reliabilityScore,
            bookOdds: sample.odds,
          })
        ) {
          chosen = sample;
          chosenOvr = ovrScore;
          break;
        }
      }
      if (!chosen || chosenOvr == null) continue;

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
        bookmaker_key: chosen.book || PROPLINE_BOOK_TOTO,
        book_odds: chosen.odds,
        stake: PLATFORM_BENCHMARK_STAKE_EUROS,
        model_prob: cand.modelProb,
        fair_odds: fairOddsFromProb(cand.modelProb),
        ovr_score: chosenOvr,
        reliability_score: reliabilityScore,
        qualified_at: chosen.capturedAt,
        status: "open",
        source: "glpm-odds-history",
        created_at: nowIso,
        updated_at: nowIso,
      });
    }
  }

  if (!inserts.length) {
    return {
      matchesScanned: matches.length,
      qualifying: 0,
      inserted: 0,
      errors: [],
    };
  }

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
      inserted: 0,
      errors: [error.message],
    };
  }

  return {
    matchesScanned: matches.length,
    qualifying: inserts.length,
    inserted: (data ?? []).length,
    errors: [],
  };
}
