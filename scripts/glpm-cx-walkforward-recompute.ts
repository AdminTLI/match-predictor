/**
 * Season-separated GLPM-CX walk-forward recompute (as-of vectors + current calibration).
 *
 * Usage:
 *   npx tsx scripts/glpm-cx-walkforward-recompute.ts --season 26/27 --league 8
 *   npx tsx scripts/glpm-cx-walkforward-recompute.ts --season all --skip-form
 *   npx tsx scripts/glpm-cx-walkforward-recompute.ts --season 25/26 --max-matches 40
 */
import fs from "fs";
import path from "path";
import {
  assembleVectorFromPrimaryRows,
  dayBefore,
  loadSeasonPrimaryRatings,
  type PrimaryRatingRow,
} from "../src/lib/glpm/assemble-vector-asof";
import { evaluateGlpmMarketsForMatch } from "../src/lib/glpm/evaluate-markets";
import { GLPM_LEAGUE_META } from "../src/lib/glpm/live-scores/league-meta";
import { runWalkforwardCxPredict } from "../src/lib/glpm-cx/walkforward-predict";
import { fetchAllRows } from "../src/lib/nations-league/fetch-all-rows";
import {
  DEFAULT_GLPM_SEASON_IDS_2026_27,
  PRIOR_GLPM_SEASON_IDS_2025_26,
  SM_LEAGUE,
  SM_SEASON_2025_26,
  SM_SEASON_2026_27,
} from "../src/lib/sportmonks/constants";
import { tryCreateServiceClient } from "../src/lib/supabase";
import {
  extractBacktestEvalRows,
  marketFamilyFromKey,
} from "../src/lib/value-opportunities/walkforward-confidence";
import {
  buildPreMatchOddsIndex,
  lookupBookOdds,
  oddsAgreeWithModel,
  type MatchJoinTarget,
  type OddsSnapshotRow,
} from "../src/lib/value-opportunities/odds-join";

const PROPLINE_LEAGUES = [
  SM_LEAGUE.PREMIER_LEAGUE,
  SM_LEAGUE.CHAMPIONSHIP,
  SM_LEAGUE.EREDIVISIE,
  SM_LEAGUE.EERSTE_DIVISIE,
  SM_LEAGUE.BUNDESLIGA,
  SM_LEAGUE.SERIE_A,
  SM_LEAGUE.LA_LIGA,
] as const;

const BOARD_FAMILIES = new Set([
  "win_probability",
  "btts",
  "goals_over_under",
  "double_chance",
  "european_handicap",
  "asian_handicap",
]);

const OU_LINES = new Set(["0.5", "1.5", "2.5", "3.5"]);

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    const [key, ...rest] = t.split("=");
    const val = rest.join("=").trim().replace(/^["']|["']$/g, "");
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

function argValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx < 0) return null;
  return process.argv[idx + 1] ?? null;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

function seasonIdsForArg(raw: string | null): number[] {
  const v = (raw ?? "all").toLowerCase();
  if (v === "25/26" || v === "2526" || v === "2025") {
    return Object.values(SM_SEASON_2025_26).filter((id) =>
      PROPLINE_LEAGUES.some((league) => {
        const map = SM_SEASON_2025_26 as Record<string, number>;
        return Object.values(map).includes(id);
      })
    );
  }
  if (v === "26/27" || v === "2627" || v === "2026") {
    return [...DEFAULT_GLPM_SEASON_IDS_2026_27].filter((id) =>
      ![SM_SEASON_2026_27.EKSTRAKLASA].includes(id)
    );
  }
  return [
    ...Object.values(SM_SEASON_2025_26).filter(
      (id) => id !== SM_SEASON_2025_26.EKSTRAKLASA
    ),
    ...DEFAULT_GLPM_SEASON_IDS_2026_27.filter(
      (id) => id !== SM_SEASON_2026_27.EKSTRAKLASA
    ),
  ];
}

function isBoardMarketKey(marketKey: string): boolean {
  const family = marketFamilyFromKey(marketKey);
  if (!BOARD_FAMILIES.has(family)) return false;
  if (family === "goals_over_under") {
    const line = marketKey.split("_").pop() ?? "";
    return OU_LINES.has(line);
  }
  return true;
}

type FinishedMatch = {
  sm_id: number;
  season_id: number;
  league_sm_id: number;
  gameweek: number | null;
  match_date: string;
  kickoff_at: string | null;
  home_team_sm_id: number;
  away_team_sm_id: number;
  home_score: number;
  away_score: number;
};

export type WalkforwardLine = {
  seasonId: number;
  seasonLabel: string;
  leagueSmId: number;
  matchSmId: number;
  matchDate: string;
  gameweek: number | null;
  marketKey: string;
  family: string;
  modelProb: number;
  hit: boolean;
  bookOdds: number | null;
  homeXg: number;
  awayXg: number;
  formApplied: boolean;
  asOfDate: string;
};

async function loadCompetitionId(
  client: NonNullable<ReturnType<typeof tryCreateServiceClient>>,
  seasonId: number
): Promise<number | null> {
  const { data } = await client
    .from("glpm_seasons")
    .select("competition_id")
    .eq("sm_id", seasonId)
    .maybeSingle();
  return data?.competition_id ?? null;
}

function priorSeasonId(seasonId: number): number | null {
  const map26 = SM_SEASON_2026_27 as Record<string, number>;
  const map25 = SM_SEASON_2025_26 as Record<string, number>;
  for (const [name, sid] of Object.entries(map26)) {
    if (sid === seasonId) return map25[name] ?? null;
  }
  return null;
}

async function processSeason(
  seasonId: number,
  opts: {
    leagueFilter: number | null;
    maxMatches: number | null;
    skipForm: boolean;
    oddsIndex: Map<string, number>;
    nameById: Map<number, string>;
    minMatchesUsed: number;
  }
): Promise<WalkforwardLine[]> {
  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("no supabase");

  const seasonLabel = PRIOR_GLPM_SEASON_IDS_2025_26.has(seasonId)
    ? "25/26"
    : "26/27";
  const competitionId = await loadCompetitionId(supabase, seasonId);
  console.log(
    `\n=== Season ${seasonId} (${seasonLabel}) competition=${competitionId} ===`
  );

  let matchQuery = supabase
    .from("glpm_matches")
    .select(
      "sm_id,season_id,league_sm_id,gameweek,match_date,kickoff_at,home_team_sm_id,away_team_sm_id,home_score,away_score"
    )
    .eq("season_id", seasonId)
    .not("home_score", "is", null)
    .not("away_score", "is", null)
    .not("match_date", "is", null);
  if (opts.leagueFilter != null) {
    matchQuery = matchQuery.eq("league_sm_id", opts.leagueFilter);
  }
  const { data: rawMatches, error } = await matchQuery;
  if (error) throw new Error(error.message);

  const matches: FinishedMatch[] = (rawMatches ?? [])
    .filter((m) => PROPLINE_LEAGUES.includes(m.league_sm_id as (typeof PROPLINE_LEAGUES)[number]))
    .map((m) => ({
      sm_id: m.sm_id,
      season_id: m.season_id,
      league_sm_id: m.league_sm_id,
      gameweek: m.gameweek != null ? Number(m.gameweek) : null,
      match_date: String(m.match_date).slice(0, 10),
      kickoff_at: m.kickoff_at,
      home_team_sm_id: m.home_team_sm_id,
      away_team_sm_id: m.away_team_sm_id,
      home_score: Number(m.home_score),
      away_score: Number(m.away_score),
    }))
    .sort((a, b) => {
      const gwA = a.gameweek ?? 10_000;
      const gwB = b.gameweek ?? 10_000;
      if (gwA !== gwB) return gwA - gwB;
      if (a.match_date !== b.match_date) {
        return a.match_date.localeCompare(b.match_date);
      }
      return a.sm_id - b.sm_id;
    });

  const limited =
    opts.maxMatches != null ? matches.slice(0, opts.maxMatches) : matches;
  console.log(`Finished fixtures: ${limited.length}/${matches.length}`);

  const primaries: PrimaryRatingRow[] = await loadSeasonPrimaryRatings(
    supabase,
    seasonId
  );
  const priorId = seasonLabel === "26/27" ? priorSeasonId(seasonId) : null;
  const priorPrimaries =
    priorId != null
      ? await loadSeasonPrimaryRatings(supabase, priorId)
      : [];
  console.log(
    `Primary rating rows: ${primaries.length}` +
      (priorId != null
        ? ` (prior ${priorId}: ${priorPrimaries.length})`
        : "")
  );

  const lines: WalkforwardLine[] = [];
  let predicted = 0;
  let skipped = 0;

  for (const match of limited) {
    const asOf = dayBefore(match.match_date);
    const homeName = opts.nameById.get(match.home_team_sm_id) ?? null;
    const awayName = opts.nameById.get(match.away_team_sm_id) ?? null;
    let home = assembleVectorFromPrimaryRows({
      teamSmId: match.home_team_sm_id,
      seasonId,
      asOfDate: asOf,
      primaries,
      teamName: homeName,
    });
    let away = assembleVectorFromPrimaryRows({
      teamSmId: match.away_team_sm_id,
      seasonId,
      asOfDate: asOf,
      primaries,
      teamName: awayName,
    });
    // Early 26/27 GWs: borrow latest 25/26 vector when same-season as-of is missing.
    // Never borrow 26/27 into 25/26.
    if (priorId != null) {
      if (!home) {
        home = assembleVectorFromPrimaryRows({
          teamSmId: match.home_team_sm_id,
          seasonId: priorId,
          asOfDate: "2099-12-31",
          primaries: priorPrimaries,
          teamName: homeName,
        });
      }
      if (!away) {
        away = assembleVectorFromPrimaryRows({
          teamSmId: match.away_team_sm_id,
          seasonId: priorId,
          asOfDate: "2099-12-31",
          primaries: priorPrimaries,
          teamName: awayName,
        });
      }
    }
    if (!home || !away) {
      skipped += 1;
      continue;
    }
    // Require minimal history (attack matches_used as proxy).
    const homeN = home.metadata.attack?.matches_used ?? 0;
    const awayN = away.metadata.attack?.matches_used ?? 0;
    if (homeN < opts.minMatchesUsed || awayN < opts.minMatchesUsed) {
      skipped += 1;
      continue;
    }

    const beforeKickoffIso =
      match.kickoff_at ?? `${match.match_date}T15:00:00.000Z`;

    let markets;
    try {
      markets = await runWalkforwardCxPredict(supabase, {
        home,
        away,
        competitionId,
        homeTeamSmId: match.home_team_sm_id,
        awayTeamSmId: match.away_team_sm_id,
        beforeKickoffIso,
        skipForm: opts.skipForm,
      });
    } catch (err) {
      skipped += 1;
      console.warn(
        `  skip match ${match.sm_id}: ${err instanceof Error ? err.message : String(err)}`
      );
      continue;
    }

    const evalRows = evaluateGlpmMarketsForMatch({
      matchSmId: match.sm_id,
      leagueSmId: match.league_sm_id,
      matchDate: match.match_date,
      modelVersion: markets.modelVersion,
      homeWin: markets.homeWin,
      draw: markets.draw,
      awayWin: markets.awayWin,
      bttsYes: markets.bttsYes,
      bttsNo: markets.bttsNo,
      overUnder: markets.overUnder,
      scoreMatrix: markets.scoreMatrix,
      actualHome: match.home_score,
      actualAway: match.away_score,
    });

    const voRows = extractBacktestEvalRows(
      evalRows.map((r) => ({
        match_sm_id: r.matchSmId,
        league_sm_id: r.leagueSmId,
        market_id: r.marketId,
        market_key: r.marketKey,
        predicted: r.predicted,
        actual: r.actual,
        match_date: r.matchDate,
      }))
    );

    for (const row of voRows) {
      if (!isBoardMarketKey(row.marketKey)) continue;
      lines.push({
        seasonId,
        seasonLabel,
        leagueSmId: row.leagueSmId,
        matchSmId: row.matchSmId,
        matchDate: String(row.matchDate),
        gameweek: match.gameweek,
        marketKey: row.marketKey,
        family: marketFamilyFromKey(row.marketKey),
        modelProb: row.predictedProb,
        hit: row.hit,
        bookOdds: (() => {
          const raw = lookupBookOdds(opts.oddsIndex, row.matchSmId, row.marketKey);
          if (raw == null) return null;
          return oddsAgreeWithModel(row.predictedProb, raw, row.marketKey)
            ? raw
            : null;
        })(),
        homeXg: markets.homeXg,
        awayXg: markets.awayXg,
        formApplied: markets.formApplied,
        asOfDate: markets.asOfDate,
      });
    }
    predicted += 1;
    if (predicted % 25 === 0) {
      console.log(
        `  predicted ${predicted} (skipped ${skipped}) @ ${match.match_date} GW${match.gameweek}`
      );
    }
  }

  console.log(
    `Done season ${seasonId}: predicted=${predicted} skipped=${skipped} lines=${lines.length}`
  );
  return lines;
}

async function main() {
  loadEnvLocal();
  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

  const seasonArg = argValue("--season");
  const leagueRaw = argValue("--league");
  const leagueFilter = leagueRaw != null ? Number(leagueRaw) : null;
  const maxRaw = argValue("--max-matches");
  const maxMatches = maxRaw != null ? Number(maxRaw) : null;
  const skipForm = hasFlag("--skip-form");
  const minMatchesUsed = Number(argValue("--min-matches") ?? "1");

  const seasonIds = seasonIdsForArg(seasonArg).filter((id) => {
    if (leagueFilter == null) return true;
    // keep seasons for that league only
    const map25 = SM_SEASON_2025_26 as Record<string, number>;
    const map26 = SM_SEASON_2026_27 as Record<string, number>;
    for (const [name, sid] of Object.entries(map25)) {
      if (sid === id) {
        const leagueId = (SM_LEAGUE as Record<string, number>)[name];
        return leagueId === leagueFilter;
      }
    }
    for (const [name, sid] of Object.entries(map26)) {
      if (sid === id) {
        const leagueId = (SM_LEAGUE as Record<string, number>)[name];
        return leagueId === leagueFilter;
      }
    }
    return true;
  });

  console.log("Seasons:", seasonIds.join(", "));
  console.log(
    `Options: league=${leagueFilter ?? "all"} maxMatches=${maxMatches ?? "all"} skipForm=${skipForm} minMatches=${minMatchesUsed}`
  );

  // Odds index across all finished PropLine matches
  const allSeasonIds = [
    ...PRIOR_GLPM_SEASON_IDS_2025_26,
    ...DEFAULT_GLPM_SEASON_IDS_2026_27,
  ];
  const allMatches = await fetchAllRows<{
    sm_id: number;
    season_id: number;
    match_date: string | null;
    kickoff_at: string | null;
    home_team_sm_id: number;
    away_team_sm_id: number;
    league_sm_id: number;
    home_score: number | null;
    away_score: number | null;
  }>({
    supabase,
    table: "glpm_matches",
    select:
      "sm_id,season_id,match_date,kickoff_at,home_team_sm_id,away_team_sm_id,league_sm_id,home_score,away_score",
    filter: (q) => q.in("season_id", [...allSeasonIds]),
  });
  const finished = allMatches.filter(
    (m) => m.home_score != null && m.away_score != null
  );
  const teamIds = [
    ...new Set(finished.flatMap((m) => [m.home_team_sm_id, m.away_team_sm_id])),
  ];
  const teams = await fetchAllRows<{ sm_id: number; name: string }>({
    supabase,
    table: "glpm_teams",
    select: "sm_id,name",
    filter: (q) => q.in("sm_id", teamIds),
  });
  const nameById = new Map(teams.map((t) => [t.sm_id, t.name]));
  const targets: MatchJoinTarget[] = finished.map((m) => ({
    sm_id: m.sm_id,
    home_name: nameById.get(m.home_team_sm_id) ?? "",
    away_name: nameById.get(m.away_team_sm_id) ?? "",
    kickoff_at: m.kickoff_at,
    match_date: m.match_date,
    season_id: m.season_id,
    league_sm_id: m.league_sm_id,
  }));

  console.log("Loading odds snapshots…");
  const snapshots = await fetchAllRows<OddsSnapshotRow>({
    supabase,
    table: "glpm_odds_snapshots",
    select:
      "match_sm_id,selection,decimal_odds,captured_at,home_team,away_team,commence_time,league_sm_id,book,source",
  });
  const { index: oddsIndex, coverage } = buildPreMatchOddsIndex(
    snapshots,
    targets
  );
  console.log("Odds coverage:", JSON.stringify(coverage, null, 2));

  const outDir = path.join(process.cwd(), "data/glpm/backtests/cx-walkforward");
  fs.mkdirSync(outDir, { recursive: true });

  const allLines: WalkforwardLine[] = [];
  for (const seasonId of seasonIds) {
    const lines = await processSeason(seasonId, {
      leagueFilter,
      maxMatches,
      skipForm,
      oddsIndex,
      nameById,
      minMatchesUsed,
    });
    allLines.push(...lines);
    const seasonPath = path.join(outDir, `season-${seasonId}.jsonl`);
    fs.writeFileSync(
      seasonPath,
      lines.map((l) => JSON.stringify(l)).join("\n") + (lines.length ? "\n" : "")
    );
    console.log(`Wrote ${seasonPath}`);
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    seasonIds,
    totalLines: allLines.length,
    matches: new Set(allLines.map((l) => l.matchSmId)).size,
    withOdds: allLines.filter((l) => l.bookOdds != null).length,
    bySeasonLabel: {
      "25/26": allLines.filter((l) => l.seasonLabel === "25/26").length,
      "26/27": allLines.filter((l) => l.seasonLabel === "26/27").length,
    },
    byFamily: Object.fromEntries(
      [...BOARD_FAMILIES].map((f) => [
        f,
        allLines.filter((l) => l.family === f).length,
      ])
    ),
    byLeague: Object.fromEntries(
      PROPLINE_LEAGUES.map((id) => [
        GLPM_LEAGUE_META[id]?.name ?? String(id),
        allLines.filter((l) => l.leagueSmId === id).length,
      ])
    ),
    oddsCoverage: coverage,
    skipForm,
  };
  const summaryPath = path.join(outDir, "summary.json");
  fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
  const allPath = path.join(outDir, "all-lines.jsonl");
  fs.writeFileSync(
    allPath,
    allLines.map((l) => JSON.stringify(l)).join("\n") +
      (allLines.length ? "\n" : "")
  );
  console.log(`\nWrote ${summaryPath}`);
  console.log(`Wrote ${allPath}`);
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
