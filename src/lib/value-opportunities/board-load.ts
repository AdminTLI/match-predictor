/**
 * Weekly Value Board: join CX predictions + latest Toto snapshots (DB only).
 */

import { tryCreateServiceClient } from "@/lib/supabase";
import {
  DEFAULT_GLPM_LEAGUE_IDS,
  DEFAULT_GLPM_SEASON_IDS_2026_27,
} from "@/lib/sportmonks/constants";
import { GLPM_LEAGUE_META } from "@/lib/glpm/live-scores/league-meta";
import {
  deriveMarketsFromScoreMatrix,
  formatSignedHandicap,
} from "@/lib/glpm-cx/derived-markets";
import { fairOddsFromProb } from "@/lib/glpm/hub-prediction-map";
import { loadGlpmCalibrationConfig } from "@/lib/glpm/glpm-calibration-config";
import { shotMarketsFromBreakdown } from "@/lib/glpm/evaluate-markets";
import {
  lookupConfidence,
  valueRowIdToMarketKey,
  type ConfidenceLayerConfig,
  type ConfidenceLookup,
} from "@/lib/value-opportunities/confidence-layer";
import {
  suggestKellyStake,
  shrunkProbability,
  type KellyStakeResult,
} from "@/lib/value-opportunities/kelly-stake";
import {
  suggestValueAction,
  type ValueActionResult,
} from "@/lib/value-opportunities/value-action";
import { computeOvrSafety } from "@/lib/value-opportunities/ovr-safety";
import { computeReliabilityScore } from "@/lib/value-opportunities/score-v2";
import {
  loadLatestTotoPricesForMatches,
  loadOddsHistoryForMatches,
  type BoardOddsHistoryPoint,
} from "@/lib/propline/snapshots";
import { PROPLINE_LOOKAHEAD_HOURS } from "@/lib/propline/config";
import { oddsCommenceAlignsWithKickoff } from "@/lib/odds-api/match-teams";
import { isNonPlayableFixture } from "@/lib/glpm/sportmonks/fixtureSchedule";
import type { OddsHistoryPoint } from "@/lib/value-opportunities/odds-move";

/** Enough open fixtures for all eight GLPM leagues in a 7-day window. */
const VALUE_BOARD_MATCH_LIMIT = 250;

function priorOddsFromHistory(
  history: OddsHistoryPoint[]
): number | null {
  if (history.length < 2) return null;
  const current = history[history.length - 1]?.decimalOdds;
  for (let i = history.length - 2; i >= 0; i -= 1) {
    if (history[i].decimalOdds !== current) return history[i].decimalOdds;
  }
  return null;
}

function historySeriesForSelection(
  series: BoardOddsHistoryPoint[] | undefined,
  book: { decimal_odds: number; captured_at: string } | null | undefined
): OddsHistoryPoint[] {
  const out: OddsHistoryPoint[] = series ? [...series] : [];
  if (book != null && Number.isFinite(book.decimal_odds) && book.decimal_odds > 1) {
    const last = out[out.length - 1];
    if (!last || last.decimalOdds !== book.decimal_odds) {
      out.push({
        decimalOdds: book.decimal_odds,
        capturedAt: book.captured_at,
      });
    }
  }
  return out;
}

export type ValueBoardRow = {
  matchSmId: number;
  leagueSmId: number;
  leagueName: string;
  homeTeamSmId: number;
  awayTeamSmId: number;
  homeTeam: string;
  awayTeam: string;
  kickoffAt: string | null;
  rowId: string;
  market: string;
  family: string;
  modelProb: number;
  fairOdds: number | null;
  bookOdds: number | null;
  /** Implied market probability from Toto (1 / bookOdds). */
  marketProb: number | null;
  priorBookOdds: number | null;
  /**
   * Decimal Move vs first filter-qualifying snapshot (filled on the client from
   * oddsHistory + active filters). Server leaves null.
   */
  oddsDelta: number | null;
  /** Same-book odds path used for filter-aware Move (ascending). */
  oddsHistory: OddsHistoryPoint[];
  modelEdgePct: number | null;
  histEdgePct: number | null;
  /** Spreadsheet OVR 0-100 (null without Toto price). */
  ovrScore: number | null;
  /**
   * History-backed Reliability 0-100 (Wilson low + sample size).
   * Replaces spreadsheet Safety = ROUND(modelProb * 100).
   */
  reliabilityScore: number;
  confidence: ConfidenceLookup | null;
  kelly: KellyStakeResult | null;
  action: ValueActionResult | null;
  oddsCapturedAt: string | null;
};

export type ValueBoardPayload = {
  generatedAt: string;
  /** Latest odds snapshot timestamp across the board (Toto / Pinnacle). */
  oddsUpdatedAt: string | null;
  windowHours: number;
  matchCount: number;
  rowCount: number;
  rows: ValueBoardRow[];
};

type Cand = { id: string; market: string; family: string; modelProb: number };

function familyForRowId(rowId: string): string {
  if (rowId.startsWith("1x2-")) return "1X2";
  if (rowId.startsWith("btts-")) return "BTTS";
  if (rowId.startsWith("ou-")) return "Goals O/U";
  if (rowId.startsWith("dc-")) return "Double chance";
  if (rowId.startsWith("eh-")) return "European handicap";
  if (rowId.startsWith("ah-")) return "Asian handicap";
  if (rowId.startsWith("tt-")) return "Team totals";
  if (rowId.startsWith("shots-") || rowId.startsWith("sot-")) return "Shots";
  if (rowId.startsWith("range-")) return "Goal range";
  return "Other";
}

/** Exported for unit tests: board market labels for a single match. */
export function buildValueBoardCandidates(input: {
  homeWin: number;
  draw: number;
  awayWin: number;
  bttsYes: number;
  bttsNo: number;
  overUnder: Record<string, { over?: number; under?: number }>;
  scoreMatrix: number[][];
  /** Kept for call-site compatibility; Selection uses Home/Away labels. */
  homeLabel: string;
  /** Kept for call-site compatibility; Selection uses Home/Away labels. */
  awayLabel: string;
  breakdown?: unknown;
}): Cand[] {
  const overUnderFull: Record<string, { over: number; under: number }> = {};
  for (const [k, v] of Object.entries(input.overUnder)) {
    overUnderFull[k] = {
      over: v.over ?? 0,
      under: v.under ?? 0,
    };
  }
  const derived = deriveMarketsFromScoreMatrix({
    scoreMatrix: input.scoreMatrix,
    homeWin: input.homeWin,
    draw: input.draw,
    awayWin: input.awayWin,
    bttsYes: input.bttsYes,
    bttsNo: input.bttsNo,
    overUnder: overUnderFull,
  });

  const cands: Cand[] = [
    { id: "1x2-home", market: "Home win", family: "1X2", modelProb: input.homeWin },
    { id: "1x2-draw", market: "Draw", family: "1X2", modelProb: input.draw },
    { id: "1x2-away", market: "Away win", family: "1X2", modelProb: input.awayWin },
    { id: "btts-yes", market: "BTTS yes", family: "BTTS", modelProb: input.bttsYes },
    { id: "btts-no", market: "BTTS no", family: "BTTS", modelProb: input.bttsNo },
  ];

  for (const line of ["0.5", "1.5", "2.5", "3.5"]) {
    const ou = input.overUnder[line];
    cands.push({
      id: `ou-over-${line}`,
      market: `Over ${line}`,
      family: "Goals O/U",
      modelProb: ou?.over ?? 0,
    });
    cands.push({
      id: `ou-under-${line}`,
      market: `Under ${line}`,
      family: "Goals O/U",
      modelProb: ou?.under ?? 0,
    });
  }

  if (derived.doubleChance) {
    cands.push(
      {
        id: "dc-1x",
        market: "1X",
        family: "Double chance",
        modelProb: derived.doubleChance.homeOrDraw,
      },
      {
        id: "dc-12",
        market: "12",
        family: "Double chance",
        modelProb: derived.doubleChance.homeOrAway,
      },
      {
        id: "dc-x2",
        market: "X2",
        family: "Double chance",
        modelProb: derived.doubleChance.drawOrAway,
      }
    );
  }

  for (const line of derived.europeanHandicap ?? []) {
    // Home-perspective line; away/draw labels use each side's own signed handicap
    // (away mirrors home so "Away EH +2.0" means away starts +2). Use Home/Away
    // (not club names) so the Selection column stays readable on /value.
    const homeTag = formatSignedHandicap(line.line);
    const awayTag = formatSignedHandicap(-line.line);
    cands.push(
      {
        id: `eh-${line.line}-h`,
        market: `Home EH ${homeTag}`,
        family: "European handicap",
        modelProb: line.home,
      },
      {
        id: `eh-${line.line}-d`,
        market: `Draw EH ${homeTag}`,
        family: "European handicap",
        modelProb: line.draw,
      },
      {
        id: `eh-${line.line}-a`,
        market: `Away EH ${awayTag}`,
        family: "European handicap",
        modelProb: line.away,
      }
    );
  }

  for (const line of derived.asianHandicap ?? []) {
    const homeTag = formatSignedHandicap(line.line);
    const awayTag = formatSignedHandicap(-line.line);
    cands.push(
      {
        id: `ah-home-${line.line}`,
        market: `Home AH ${homeTag}`,
        family: "Asian handicap",
        modelProb: line.homeCover,
      },
      {
        id: `ah-away-${line.line}`,
        market: `Away AH ${awayTag}`,
        family: "Asian handicap",
        modelProb: line.awayCover,
      }
    );
  }

  for (const line of derived.teamTotals ?? []) {
    cands.push(
      {
        id: `tt-home-over-${line.line}`,
        market: `Home Over ${line.line}`,
        family: "Team totals",
        modelProb: line.homeOver,
      },
      {
        id: `tt-home-under-${line.line}`,
        market: `Home Under ${line.line}`,
        family: "Team totals",
        modelProb: line.homeUnder,
      },
      {
        id: `tt-away-over-${line.line}`,
        market: `Away Over ${line.line}`,
        family: "Team totals",
        modelProb: line.awayOver,
      },
      {
        id: `tt-away-under-${line.line}`,
        market: `Away Under ${line.line}`,
        family: "Team totals",
        modelProb: line.awayUnder,
      }
    );
  }

  const shots = shotMarketsFromBreakdown(input.breakdown);
  if (shots && shots.totalShots > 0) {
    for (const line of shots.shotsOverUnder ?? []) {
      cands.push(
        {
          id: `shots-over-${line.line}`,
          market: `Shots Over ${line.line}`,
          family: "Shots",
          modelProb: line.over,
        },
        {
          id: `shots-under-${line.line}`,
          market: `Shots Under ${line.line}`,
          family: "Shots",
          modelProb: line.under,
        }
      );
    }
    for (const line of shots.sotOver ?? []) {
      cands.push({
        id: `sot-over-${line.line}`,
        market: `SoT Over ${line.line}`,
        family: "Shots",
        modelProb: line.over,
      });
    }
  }

  return cands.filter((c) => Number.isFinite(c.modelProb) && c.modelProb > 0);
}

export async function loadValueBoard(opts?: {
  windowHours?: number;
  bankroll?: number;
  leagueSmId?: number | null;
}): Promise<ValueBoardPayload> {
  const windowHours = opts?.windowHours ?? PROPLINE_LOOKAHEAD_HOURS;
  const bankroll = opts?.bankroll ?? 100;
  const generatedAt = new Date().toISOString();
  const empty: ValueBoardPayload = {
    generatedAt,
    oddsUpdatedAt: null,
    windowHours,
    matchCount: 0,
    rowCount: 0,
    rows: [],
  };

  const supabase = tryCreateServiceClient();
  if (!supabase) return empty;

  const now = new Date();
  const to = new Date(now.getTime() + windowHours * 3_600_000);

  let matchQuery = supabase
    .from("glpm_matches")
    .select(
      "sm_id,home_team_sm_id,away_team_sm_id,kickoff_at,match_date,league_sm_id,season_id,status,state_id"
    )
    .in("season_id", DEFAULT_GLPM_SEASON_IDS_2026_27)
    .or("home_score.is.null,away_score.is.null")
    .gte("kickoff_at", now.toISOString())
    .lte("kickoff_at", to.toISOString())
    .order("kickoff_at", { ascending: true })
    .limit(VALUE_BOARD_MATCH_LIMIT);

  if (opts?.leagueSmId != null) {
    matchQuery = matchQuery.eq("league_sm_id", opts.leagueSmId);
  } else {
    matchQuery = matchQuery.in("league_sm_id", DEFAULT_GLPM_LEAGUE_IDS);
  }

  const { data: matchRows } = await matchQuery;
  const matches = (matchRows ?? []).filter(
    (m) =>
      !isNonPlayableFixture({
        id: m.sm_id,
        stateId: m.state_id,
        stateName: m.status,
      })
  );
  if (!matches.length) return empty;

  const teamIds = [
    ...new Set(matches.flatMap((m) => [m.home_team_sm_id, m.away_team_sm_id])),
  ];
  const matchIds = matches.map((m) => m.sm_id);
  const leagueIds = [
    ...new Set(
      matches
        .map((m) => m.league_sm_id)
        .filter((id): id is number => id != null)
    ),
  ];

  const [{ data: teams }, { data: cxRows }, latestOdds, confidenceEntries] =
    await Promise.all([
      supabase.from("glpm_teams").select("sm_id,name").in("sm_id", teamIds),
      supabase
        .from("glpm_cx_prediction_history")
        .select(
          "match_sm_id,home_win_pct,draw_pct,away_win_pct,btts_yes_pct,btts_no_pct,over_under,score_matrix,breakdown,executed_at"
        )
        .in("match_sm_id", matchIds)
        .order("executed_at", { ascending: false })
        .limit(matchIds.length * 3),
      loadLatestTotoPricesForMatches(matchIds),
      Promise.all(
        leagueIds.map(async (id) => {
          const cal = await loadGlpmCalibrationConfig(id, supabase);
          return [id, cal.confidenceLayer] as const;
        })
      ),
    ]);

  const teamName = new Map((teams ?? []).map((t) => [t.sm_id, t.name]));
  const latestCx = new Map<
    number,
    (typeof cxRows extends (infer U)[] | null ? U : never)
  >();
  for (const row of cxRows ?? []) {
    if (row.match_sm_id == null) continue;
    if (latestCx.has(row.match_sm_id)) continue;
    latestCx.set(row.match_sm_id, row);
  }

  const confidenceByLeague = new Map<number, ConfidenceLayerConfig>(
    confidenceEntries
  );
  const oddsHistoryByMatch = await loadOddsHistoryForMatches(
    matchIds,
    latestOdds
  );

  const rows: ValueBoardRow[] = [];

  for (const match of matches) {
    const cx = latestCx.get(match.sm_id);
    if (!cx?.score_matrix?.length) continue;
    const leagueSmId = match.league_sm_id ?? 0;
    const homeTeam = teamName.get(match.home_team_sm_id) ?? "Home";
    const awayTeam = teamName.get(match.away_team_sm_id) ?? "Away";
    const leagueName =
      GLPM_LEAGUE_META[leagueSmId]?.name ?? `League ${leagueSmId}`;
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
      breakdown: cx.breakdown,
    });

    const rawBookBySel = latestOdds.get(match.sm_id) ?? {};
    // Drop stale book rows whose PropLine commence no longer matches kickoff
    // (common after postponements when old snapshots still point at match_sm_id).
    const bookBySel = Object.fromEntries(
      Object.entries(rawBookBySel).filter(([, price]) =>
        oddsCommenceAlignsWithKickoff(match.kickoff_at, price.commence_time)
      )
    );
    const historyBySel = oddsHistoryByMatch.get(match.sm_id) ?? {};
    const confidenceLayer = confidenceByLeague.get(leagueSmId) ?? null;
    // When Toto/Pinnacle (or upload) has nothing for this fixture yet, still
    // publish model markets so every league slate appears on the board.
    const matchHasAnyBook = Object.keys(bookBySel).length > 0;

    for (const cand of cands) {
      const book = bookBySel[cand.id];
      const bookOdds = book?.decimal_odds ?? null;
      if (bookOdds == null && matchHasAnyBook) continue;

      const oddsHistory = historySeriesForSelection(
        historyBySel[cand.id],
        book
      );
      const priorBookOdds = priorOddsFromHistory(oddsHistory);
      const fairOdds = fairOddsFromProb(cand.modelProb);
      const modelEdgePct =
        cand.modelProb > 0 ? (cand.modelProb * bookOdds - 1) * 100 : null;
      const marketKey = valueRowIdToMarketKey(cand.id);
      const confidence =
        marketKey && confidenceLayer
          ? lookupConfidence(marketKey, cand.modelProb, confidenceLayer)
          : null;
      const kelly = confidence
        ? suggestKellyStake({
            modelProb: cand.modelProb,
            decimalOdds: bookOdds,
            confidence,
            bankroll,
          })
        : null;
      const histEdgePct =
        kelly != null
          ? (kelly.pUsed * bookOdds - 1) * 100
          : confidence && confidence.n > 0
            ? (shrunkProbability(cand.modelProb, confidence) * bookOdds - 1) *
              100
            : null;
      const action = suggestValueAction({
        bookOdds,
        confidence: confidence ?? undefined,
        kelly: kelly ?? undefined,
        modelEdgePct,
        histEdgePct,
        marketKey,
        leagueSmId,
      });
      const { ovrScore } = computeOvrSafety({
        modelProb: cand.modelProb,
        bookOdds,
      });
      const reliabilityScore = confidence
        ? computeReliabilityScore(confidence).reliabilityScore
        : 0;
      const marketProb = bookOdds > 1 ? 1 / bookOdds : null;

      rows.push({
        matchSmId: match.sm_id,
        leagueSmId,
        leagueName,
        homeTeamSmId: match.home_team_sm_id,
        awayTeamSmId: match.away_team_sm_id,
        homeTeam,
        awayTeam,
        kickoffAt: match.kickoff_at,
        rowId: cand.id,
        market: cand.market,
        family: cand.family || familyForRowId(cand.id),
        modelProb: cand.modelProb,
        fairOdds,
        bookOdds,
        marketProb,
        priorBookOdds,
        oddsDelta: null,
        oddsHistory,
        modelEdgePct,
        histEdgePct,
        ovrScore,
        reliabilityScore,
        confidence,
        kelly,
        action,
        oddsCapturedAt: book?.captured_at ?? null,
      });
    }
  }

  let oddsUpdatedAt: string | null = null;
  for (const row of rows) {
    if (!row.oddsCapturedAt) continue;
    if (!oddsUpdatedAt || row.oddsCapturedAt > oddsUpdatedAt) {
      oddsUpdatedAt = row.oddsCapturedAt;
    }
  }

  return {
    generatedAt,
    oddsUpdatedAt,
    windowHours,
    matchCount: matches.length,
    rowCount: rows.length,
    rows,
  };
}
