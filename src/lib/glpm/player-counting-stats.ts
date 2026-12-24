import { parseStatValue, SM_STAT_TYPE } from "@/lib/sportmonks/statTypes";
import type { SmFixture, SmLineupDetail } from "@/lib/sportmonks/types";

const PLAYER_STAT = {
  GOALS: 52,
  ASSISTS: 79,
  SHOTS: SM_STAT_TYPE.SHOTS_TOTAL,
  KEY_PASSES: SM_STAT_TYPE.KEY_PASSES,
} as const;

export type PlayerCountingStats = {
  goals: number | null;
  assists: number | null;
  shots: number | null;
  keyPasses: number | null;
};

function detailValue(details: SmLineupDetail[] | undefined, typeId: number, names: string[]): number | null {
  for (const detail of details ?? []) {
    const name = (detail.type?.code ?? detail.type?.name ?? "").toLowerCase();
    const match =
      detail.type_id === typeId ||
      names.some((token) => name === token || name.replace(/_/g, " ") === token);
    if (!match) continue;
    return parseStatValue(detail.data?.value ?? detail.value);
  }
  return null;
}

export function countingStatsFromLineup(details: SmLineupDetail[] | undefined): PlayerCountingStats {
  return {
    goals: detailValue(details, PLAYER_STAT.GOALS, ["goals", "goal"]),
    assists: detailValue(details, PLAYER_STAT.ASSISTS, ["assists", "assist"]),
    shots: detailValue(details, PLAYER_STAT.SHOTS, ["shots-total", "shots total", "shots"]),
    keyPasses: detailValue(details, PLAYER_STAT.KEY_PASSES, ["key-passes", "key passes"]),
  };
}

export function aggregateCountingStatsFromFixtures(
  fixtures: unknown[],
  teamSmId: number
): Map<number, PlayerCountingStats> {
  const totals = new Map<number, PlayerCountingStats>();
  for (const payload of fixtures) {
    if (!payload || typeof payload !== "object") continue;
    const fixture = payload as SmFixture;
    for (const row of fixture.lineups ?? []) {
      if (row.team_id !== teamSmId) continue;
      const playerSmId = row.player_id ?? row.player?.id;
      if (playerSmId == null) continue;
      const stats = countingStatsFromLineup(row.details);
      const cur = totals.get(playerSmId) ?? {
        goals: null,
        assists: null,
        shots: null,
        keyPasses: null,
      };
      for (const key of ["goals", "assists", "shots", "keyPasses"] as const) {
        if (stats[key] == null) continue;
        cur[key] = (cur[key] ?? 0) + stats[key]!;
      }
      totals.set(playerSmId, cur);
    }
  }
  return totals;
}

export function hasAnyCountingStat(stats: PlayerCountingStats | undefined): boolean {
  if (!stats) return false;
  return stats.goals != null || stats.assists != null || stats.shots != null || stats.keyPasses != null;
}
