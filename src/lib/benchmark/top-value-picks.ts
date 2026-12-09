import {
  benchmarkServiceClient,
  type PlatformBenchmarkPickRow,
} from "@/lib/benchmark/db";

export type PlatformTopValuePick = {
  matchSmId: number;
  homeTeamName: string;
  awayTeamName: string;
  kickoffAt: string | null;
  marketLabel: string;
  family: string | null;
  bookOdds: number;
  ovrScore: number;
  reliabilityScore: number;
  combinedScore: number;
  rowId: string;
};

/** Top open platform ledger picks by OVR + Reliability. */
export async function loadTopPlatformValuePicks(
  limit = 5
): Promise<PlatformTopValuePick[]> {
  const client = benchmarkServiceClient();
  if (!client) return [];

  const { data, error } = await client
    .from("platform_benchmark_picks")
    .select(
      "match_sm_id,home_team_name,away_team_name,kickoff_at,market_label,family,book_odds,ovr_score,reliability_score,row_id"
    )
    .eq("status", "open")
    .limit(80);

  if (error || !data?.length) return [];

  const rows = data as Array<
    Pick<
      PlatformBenchmarkPickRow,
      | "match_sm_id"
      | "home_team_name"
      | "away_team_name"
      | "kickoff_at"
      | "market_label"
      | "family"
      | "book_odds"
      | "ovr_score"
      | "reliability_score"
      | "row_id"
    >
  >;

  return rows
    .map((row) => {
      const ovr = Number(row.ovr_score) || 0;
      const rel = Number(row.reliability_score) || 0;
      return {
        matchSmId: row.match_sm_id,
        homeTeamName: row.home_team_name ?? "Home",
        awayTeamName: row.away_team_name ?? "Away",
        kickoffAt: row.kickoff_at,
        marketLabel: row.market_label,
        family: row.family,
        bookOdds: Number(row.book_odds) || 0,
        ovrScore: ovr,
        reliabilityScore: rel,
        combinedScore: ovr + rel,
        rowId: row.row_id,
      };
    })
    .sort((a, b) => b.combinedScore - a.combinedScore)
    .slice(0, Math.max(1, limit));
}

export function isOraclePlanAccess(input: {
  plan: string | null | undefined;
  role: string | null | undefined;
}): boolean {
  if (input.role === "admin") return true;
  return String(input.plan ?? "").toLowerCase() === "oracle";
}
