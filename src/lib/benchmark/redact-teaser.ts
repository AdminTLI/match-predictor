import type { PlatformTopValuePick } from "@/lib/benchmark/top-value-picks";

export function redactPublicValueTeaser(
  picks: PlatformTopValuePick[]
): PlatformTopValuePick[] {
  return picks.map((pick, index) => ({
    ...pick,
    matchSmId: index + 1,
    homeTeamName: "Home",
    awayTeamName: "Away",
    kickoffAt: null,
    marketLabel: "Market",
    family: null,
    bookOdds: 1.9,
    ovrScore: 80,
    reliabilityScore: 70,
    combinedScore: 150,
    rowId: `placeholder-${index + 1}`,
  }));
}
