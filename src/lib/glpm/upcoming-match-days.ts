import type { GlpmHubUpcomingMatch } from "@/lib/glpm/hub-types";
import { matchLocalYmd } from "@/lib/glpm/home-fixtures-window";

export type UpcomingMatchDay = {
  day: string | null;
  matches: GlpmHubUpcomingMatch[];
};

function kickoffKey(match: GlpmHubUpcomingMatch): string {
  return match.kickoffAt ?? match.date ?? "";
}

/** Group upcoming cards by local match day, keeping kickoff order inside each day. */
export function groupUpcomingMatchesByDay(matches: GlpmHubUpcomingMatch[]): UpcomingMatchDay[] {
  const groups: UpcomingMatchDay[] = [];
  const indexByDay = new Map<string, number>();

  for (const match of matches) {
    const day = matchLocalYmd(match);
    const key = day ?? "";
    const existing = indexByDay.get(key);
    if (existing == null) {
      indexByDay.set(key, groups.length);
      groups.push({ day, matches: [match] });
      continue;
    }
    groups[existing]!.matches.push(match);
  }

  for (const group of groups) {
    group.matches.sort((a, b) => {
      const byKickoff = kickoffKey(a).localeCompare(kickoffKey(b));
      if (byKickoff !== 0) return byKickoff;
      return a.matchSmId - b.matchSmId;
    });
  }

  groups.sort((a, b) => {
    if (a.day == null && b.day == null) return 0;
    if (a.day == null) return 1;
    if (b.day == null) return -1;
    return a.day.localeCompare(b.day);
  });

  return groups;
}
