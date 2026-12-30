import type { PlatformTopValuePick } from "@/lib/benchmark/top-value-picks";

/**
 * Public marketing teaser: teams, kickoff, and odds are real. The market,
 * selection, model scores, and ids are replaced with placeholders so the
 * blurred values cannot be read from the page source.
 */
export function redactPublicValueTeaser(
  picks: PlatformTopValuePick[]
): PlatformTopValuePick[] {
  return picks.map((pick, index) => ({
    matchSmId: index + 1,
    homeTeamName: pick.homeTeamName,
    awayTeamName: pick.awayTeamName,
    kickoffAt: pick.kickoffAt,
    marketLabel: "Market selection",
    family: null,
    bookOdds: pick.bookOdds,
    ovrScore: 80,
    reliabilityScore: 70,
    combinedScore: 150,
    rowId: `placeholder-${index + 1}`,
  }));
}
