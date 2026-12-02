/**
 * Weekly Value Board: join CX predictions + latest Toto snapshots (DB only).
 */

import { tryCreateServiceClient } from "@/lib/supabase";
import { DEFAULT_GLPM_SEASON_IDS_2026_27, SM_LEAGUE } from "@/lib/sportmonks/constants";
import { GLPM_LEAGUE_META } from "@/lib/glpm/live-scores/league-meta";
import { deriveMarketsFromScoreMatrix } from "@/lib/glpm-cx/derived-markets";
import { fairOddsFromProb } from "@/lib/glpm/hub-prediction-map";
import { loadGlpmCalibrationConfig } from "@/lib/glpm/glpm-calibration-config";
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
import {
  loadLatestTotoPricesForMatches,
  loadPriorTotoPricesForMatches,
} from "@/lib/propline/snapshots";
import { PROPLINE_LOOKAHEAD_HOURS } from "@/lib/propline/config";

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
  oddsDelta: number | null;
  modelEdgePct: number | null;
  histEdgePct: number | null;
  /** Spreadsheet OVR 0-100 (null without Toto price). */
  ovrScore: number | null;
  /** Spreadsheet Safety = ROUND(modelProb * 100). */
  safetyScore: number;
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

function buildCandidates(input: {
  homeWin: number;
  draw: number;
  awayWin: number;
  bttsYes: number;
  bttsNo: number;
  overUnder: Record<string, { over?: number; under?: number }>;
  scoreMatrix: number[][];
  homeLabel: string;
  awayLabel: string;
  shots?: {
    shotsOverUnder?: Array<{ line: number; over: number; under: number }>;
    sotOver?: Array<{ line: number; over: number }>;
    totalShots?: number;
  } | null;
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
    cands.push(
      {
        id: `eh-${line.line}-h`,
        market: `${input.homeLabel} EH ${line.line}`,
        family: "European handicap",
        modelProb: line.home,
      },
      {
        id: `eh-${line.line}-d`,
        market: `Draw EH ${line.line}`,
        family: "European handicap",
        modelProb: line.draw,
      },
      {
        id: `eh-${line.line}-a`,
        market: `${input.awayLabel} EH ${line.line}`,
        family: "European handicap",
        modelProb: line.away,
      }
    );
  }

  for (const line of derived.asianHandicap ?? []) {
    cands.push(
      {
        id: `ah-home-${line.line}`,
        market: `${input.homeLabel} AH ${line.line}`,
        family: "Asian handicap",
        modelProb: line.homeCover,
      },
      {
        id: `ah-away-${line.line}`,
        market: `${input.awayLabel} AH ${-line.line}`,
        family: "Asian handicap",
        modelProb: line.awayCover,
      }
    );
  }

  for (const line of derived.teamTotals ?? []) {
    cands.push(
      {
        id: `tt-home-over-${line.line}`,
        market: `${input.homeLabel} Over ${line.line}`,
        family: "Team totals",
        modelProb: line.homeOver,
      },
      {
        id: `tt-home-under-${line.line}`,
        market: `${input.homeLabel} Under ${line.line}`,
        family: "Team totals",
        modelProb: line.homeUnder,
      },
      {
        id: `tt-away-over-${line.line}`,
        market: `${input.awayLabel} Over ${line.line}`,
        family: "Team totals",
        modelProb: line.awayOver,
      },
      {
        id: `tt-away-under-${line.line}`,
        market: `${input.awayLabel} Under ${line.line}`,
        family: "Team totals",
        modelProb: line.awayUnder,
      }
    );
  }

  const shots = input.shots;
  if (shots && (shots.totalShots ?? 0) > 0) {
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
      "sm_id,home_team_sm_id,away_team_sm_id,kickoff_at,match_date,league_sm_id,season_id"
    )
    .in("season_id", DEFAULT_GLPM_SEASON_IDS_2026_27)
    .or("home_score.is.null,away_score.is.null")
    .gte("kickoff_at", now.toISOString())
    .lte("kickoff_at", to.toISOString())
    .order("kickoff_at", { ascending: true })
    .limit(80);

  if (opts?.leagueSmId != null) {
    matchQuery = matchQuery.eq("league_sm_id", opts.leagueSmId);
  } else {
    matchQuery = matchQuery.in("league_sm_id", [
      SM_LEAGUE.PREMIER_LEAGUE,
      SM_LEAGUE.EREDIVISIE,
      SM_LEAGUE.BUNDESLIGA,
      SM_LEAGUE.SERIE_A,
      SM_LEAGUE.CHAMPIONSHIP,
    ]);
  }

  const { data: matches } = await matchQuery;
  if (!matches?.length) return empty;

  const teamIds = [
    ...new Set(matches.flatMap((m) => [m.home_team_sm_id, m.away_team_sm_id])),
  ];
  const { data: teams } = await supabase
    .from("glpm_teams")
    .select("sm_id,name")
    .in("sm_id", teamIds);
  const teamName = new Map((teams ?? []).map((t) => [t.sm_id, t.name]));

  const matchIds = matches.map((m) => m.sm_id);
  const { data: cxRows } = await supabase
    .from("glpm_cx_prediction_history")
    .select(
      "match_sm_id,home_win_pct,draw_pct,away_win_pct,btts_yes_pct,btts_no_pct,over_under,score_matrix,breakdown,executed_at"
    )
    .in("match_sm_id", matchIds)
    .order("executed_at", { ascending: false })
    .limit(matchIds.length * 3);

  const latestCx = new Map<number, (typeof cxRows extends (infer U)[] | null ? U : never)>();
  for (const row of cxRows ?? []) {
    if (row.match_sm_id == null) continue;
    if (latestCx.has(row.match_sm_id)) continue;
    latestCx.set(row.match_sm_id, row);
  }

  const latestOdds = await loadLatestTotoPricesForMatches(matchIds);
  const priorOdds = await loadPriorTotoPricesForMatches(matchIds, latestOdds);

  const leagueIds = [
    ...new Set(
      matches
        .map((m) => m.league_sm_id)
        .filter((id): id is number => id != null)
    ),
  ];
  const confidenceByLeague = new Map<number, ConfidenceLayerConfig>();
  await Promise.all(
    leagueIds.map(async (id) => {
      const cal = await loadGlpmCalibrationConfig(id, supabase);
      confidenceByLeague.set(id, cal.confidenceLayer);
    })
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
    const breakdown = (cx.breakdown ?? {}) as Record<string, unknown>;
    const shotMarkets = breakdown.shotMarkets as
      | {
          shotsOverUnder?: Array<{ line: number; over: number; under: number }>;
          sotOver?: Array<{ line: number; over: number }>;
          totalShots?: number;
        }
      | undefined;

    const cands = buildCandidates({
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
      shots: shotMarkets ?? null,
    });

    const bookBySel = latestOdds.get(match.sm_id) ?? {};
    const priorBySel = priorOdds.get(match.sm_id) ?? {};
    const confidenceLayer = confidenceByLeague.get(leagueSmId) ?? null;

    for (const cand of cands) {
      const book = bookBySel[cand.id];
      const bookOdds = book?.decimal_odds ?? null;
      const priorBookOdds = priorBySel[cand.id] ?? null;
      const oddsDelta =
        bookOdds != null && priorBookOdds != null
          ? bookOdds - priorBookOdds
          : null;
      const fairOdds = fairOddsFromProb(cand.modelProb);
      const modelEdgePct =
        bookOdds != null && cand.modelProb > 0
          ? (cand.modelProb * bookOdds - 1) * 100
          : null;
      const marketKey = valueRowIdToMarketKey(cand.id);
      const confidence =
        marketKey && confidenceLayer
          ? lookupConfidence(marketKey, cand.modelProb, confidenceLayer)
          : null;
      const kelly =
        confidence && bookOdds != null
          ? suggestKellyStake({
              modelProb: cand.modelProb,
              decimalOdds: bookOdds,
              confidence,
              bankroll,
            })
          : null;
      const histEdgePct =
        kelly != null && bookOdds != null
          ? (kelly.pUsed * bookOdds - 1) * 100
          : confidence && bookOdds != null && confidence.n > 0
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
      const { ovrScore, safetyScore } = computeOvrSafety({
        modelProb: cand.modelProb,
        bookOdds,
      });
      const marketProb =
        bookOdds != null && bookOdds > 1 ? 1 / bookOdds : null;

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
        oddsDelta,
        modelEdgePct,
        histEdgePct,
        ovrScore,
        safetyScore,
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
