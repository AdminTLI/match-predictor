import type { PlatformTopValuePick } from "@/lib/benchmark/top-value-picks";

/**
 * Public marketing teaser: teams, kickoff, market type, and odds are real.
 * The exact selection, model scores, and ids are replaced with placeholders so
 * the blurred values cannot be read from the page source.
 */
export function redactPublicValueTeaser(
  picks: PlatformTopValuePick[]
): PlatformTopValuePick[] {
  return picks.map((pick, index) => ({
    matchSmId: index + 1,
    homeTeamName: pick.homeTeamName,
    awayTeamName: pick.awayTeamName,
    kickoffAt: pick.kickoffAt,
    marketLabel: "Selection",
    family: pick.family,
    bookOdds: pick.bookOdds,
    ovrScore: 80,
    reliabilityScore: 70,
    combinedScore: 150,
    rowId: `placeholder-${index + 1}`,
  }));
}
