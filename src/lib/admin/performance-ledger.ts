import { groupBenchmarkRows, type AdminBreakdownRow } from "@/lib/admin/group-by";
import {
  passesAdminLane,
  type AdminReliabilityMin,
} from "@/lib/admin/reliability-lane";
import {
  adminWindowRange,
  settledAtInAdminWindow,
  type AdminWindow,
} from "@/lib/admin/windows";
import {
  buildBenchmarkAggregate,
  type BenchmarkAggregate,
} from "@/lib/benchmark/aggregate";
import {
  benchmarkServiceClient,
  type PlatformBenchmarkPickRow,
} from "@/lib/benchmark/db";
import { buildBenchmarkCompareSeries } from "@/lib/benchmark/series";
import { GLPM_LEAGUE_META } from "@/lib/glpm/live-scores/league-meta";
import { portfolioServiceClient } from "@/lib/portfolio/db";
import { loadLatestTotoPricesForMatches } from "@/lib/propline/snapshots";

export type AdminOpenPick = {
  id: string;
  matchSmId: number;
  kickoffAt: string | null;
  homeTeam: string | null;
  awayTeam: string | null;
  marketLabel: string;
  family: string | null;
  leagueName: string;
  ovrScore: number;
  reliabilityScore: number;
  bookOdds: number;
  /** Current board odds − odds when the pick first qualified. */
  oddsMove: number | null;
  stake: number;
};

export type PerformanceLedgerPayload = {
  window: AdminWindow;
  reliabilityMin: AdminReliabilityMin;
  from: string | null;
  to: string;
  platform: BenchmarkAggregate & { stakeAtRisk: number };
  portfolios: BenchmarkAggregate;
  series: ReturnType<typeof buildBenchmarkCompareSeries>;
  byMarket: AdminBreakdownRow[];
  byLeague: AdminBreakdownRow[];
  openPicks: AdminOpenPick[];
};

function leagueLabel(leagueSmId: number | null | undefined): string {
  if (leagueSmId == null) return "Unknown";
  return GLPM_LEAGUE_META[leagueSmId]?.name ?? `League ${leagueSmId}`;
}

type LedgerSelect = Pick<
  PlatformBenchmarkPickRow,
  | "id"
  | "match_sm_id"
  | "league_sm_id"
  | "home_team_name"
  | "away_team_name"
  | "kickoff_at"
  | "market_label"
  | "family"
  | "book_odds"
  | "stake"
  | "model_prob"
  | "ovr_score"
  | "reliability_score"
  | "row_id"
  | "status"
  | "hit"
  | "pnl"
  | "settled_at"
>;

export async function loadPerformanceLedger(input: {
  window: AdminWindow;
  reliabilityMin: AdminReliabilityMin;
  now?: Date;
}): Promise<PerformanceLedgerPayload> {
  const range = adminWindowRange(input.window, input.now ?? new Date());
  const platformClient = benchmarkServiceClient();
  const portfolioClient = portfolioServiceClient();
  if (!platformClient || !portfolioClient) {
    throw new Error("Database is not configured.");
  }

  const selectCols =
    "id,match_sm_id,league_sm_id,home_team_name,away_team_name,kickoff_at,market_label,family,book_odds,stake,model_prob,ovr_score,reliability_score,row_id,status,hit,pnl,settled_at";

  let settledQuery = platformClient
    .from("platform_benchmark_picks")
    .select(selectCols)
    .eq("status", "settled")
    .gte("ovr_score", 70)
    .gte("reliability_score", input.reliabilityMin);
  if (range.fromIso) {
    settledQuery = settledQuery
      .gte("settled_at", range.fromIso)
      .lte("settled_at", range.toIso);
  } else {
    settledQuery = settledQuery.lte("settled_at", range.toIso);
  }

  const [settledRes, openRes, portfolioRes] = await Promise.all([
    settledQuery,
    platformClient
      .from("platform_benchmark_picks")
      .select(selectCols)
      .eq("status", "open")
      .gte("ovr_score", 70)
      .gte("reliability_score", input.reliabilityMin),
    portfolioClient
      .from("user_portfolio_positions")
      .select("status,hit,pnl,stake,book_odds,settled_at")
      .is("anonymized_at", null)
      .in("status", ["open", "settled"]),
  ]);

  if (settledRes.error) throw new Error(settledRes.error.message);
  if (openRes.error) throw new Error(openRes.error.message);
  if (portfolioRes.error) throw new Error(portfolioRes.error.message);

  const allSettled = ((settledRes.data ?? []) as LedgerSelect[]).filter((r) =>
    passesAdminLane(r, input.reliabilityMin)
  );
  const open = ((openRes.data ?? []) as LedgerSelect[]).filter((r) =>
    passesAdminLane(r, input.reliabilityMin)
  );

  const settled = allSettled.filter((r) =>
    settledAtInAdminWindow(r.settled_at, range.fromIso, range.toIso)
  );

  const platformAgg = buildBenchmarkAggregate(settled, open.length, [
    ...settled,
    ...open,
  ]);
  const stakeAtRisk = open.reduce((s, r) => s + (Number(r.stake) || 0), 0);

  const portfolioRows = (portfolioRes.data ?? []) as Array<{
    status: string;
    hit: boolean | null;
    pnl: number | null;
    stake: number | null;
    book_odds: number | null;
    settled_at: string | null;
  }>;
  const portfolioSettled = portfolioRows.filter(
    (r) =>
      r.status === "settled" &&
      settledAtInAdminWindow(r.settled_at, range.fromIso, range.toIso)
  );
  const portfolioOpen = portfolioRows.filter((r) => r.status === "open");

  const byMarket = groupBenchmarkRows(
    settled,
    open,
    (r) => (r as LedgerSelect).family || (r as LedgerSelect).market_label || "other",
    (key) => key
  ).sort((a, b) => b.settled - a.settled);

  const byLeague = groupBenchmarkRows(
    settled,
    open,
    (r) => String((r as LedgerSelect).league_sm_id ?? "unknown"),
    (key) => {
      const id = Number(key);
      return Number.isFinite(id) ? leagueLabel(id) : "Unknown";
    }
  ).sort((a, b) => b.settled - a.settled);

  const openSorted = open
    .slice()
    .sort((a, b) =>
      String(a.kickoff_at ?? "").localeCompare(String(b.kickoff_at ?? ""))
    )
    .slice(0, 50);

  const latestByMatch = await loadLatestTotoPricesForMatches(
    [...new Set(openSorted.map((r) => r.match_sm_id).filter(Boolean))]
  );

  const openPicks: AdminOpenPick[] = openSorted.map((r) => {
    const taken = Number(r.book_odds);
    const current =
      r.row_id != null
        ? latestByMatch.get(r.match_sm_id)?.[r.row_id]?.decimal_odds
        : undefined;
    const oddsMove =
      Number.isFinite(taken) &&
      taken > 1 &&
      current != null &&
      Number.isFinite(current) &&
      current > 1
        ? current - taken
        : null;
    return {
      id: r.id,
      matchSmId: r.match_sm_id,
      kickoffAt: r.kickoff_at,
      homeTeam: r.home_team_name,
      awayTeam: r.away_team_name,
      marketLabel: r.market_label,
      family: r.family,
      leagueName: leagueLabel(r.league_sm_id),
      ovrScore: Number(r.ovr_score),
      reliabilityScore: Number(r.reliability_score),
      bookOdds: taken,
      oddsMove,
      stake: Number(r.stake),
    };
  });

  return {
    window: input.window,
    reliabilityMin: input.reliabilityMin,
    from: range.fromIso,
    to: range.toIso,
    platform: { ...platformAgg, stakeAtRisk },
    portfolios: buildBenchmarkAggregate(
      portfolioSettled,
      portfolioOpen.length,
      [...portfolioSettled, ...portfolioOpen]
    ),
    series: buildBenchmarkCompareSeries(settled, portfolioSettled),
    byMarket,
    byLeague,
    openPicks,
  };
}
