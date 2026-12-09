import type { BenchmarkAggregate } from "@/lib/benchmark/aggregate";
import {
  buildBenchmarkSuggestions,
  type BenchmarkSuggestion,
  type SuggestionBucket,
} from "@/lib/benchmark/suggestions";

export type PortfolioInsightPosition = {
  status: string;
  hit: boolean | null;
  pnl: number | null;
  stake: number;
  bookOdds: number;
  family: string | null;
  settledAt: string | null;
};

export type PortfolioDeepStats = {
  avgStake: number | null;
  avgOddsOpen: number | null;
  avgOddsSettled: number | null;
  profitFactor: number | null;
  expectancy: number | null;
  maxDrawdownStake: number | null;
  longestWinStreak: number;
  longestLoseStreak: number;
  concentrationTopFamily: number | null;
  concentrationTopFamilyLabel: string | null;
};

function mean(nums: number[]): number | null {
  if (!nums.length) return null;
  return nums.reduce((s, n) => s + n, 0) / nums.length;
}

function streakStats(hits: boolean[]): {
  longestWin: number;
  longestLose: number;
} {
  let longestWin = 0;
  let longestLose = 0;
  let curWin = 0;
  let curLose = 0;
  for (const hit of hits) {
    if (hit) {
      curWin += 1;
      curLose = 0;
      longestWin = Math.max(longestWin, curWin);
    } else {
      curLose += 1;
      curWin = 0;
      longestLose = Math.max(longestLose, curLose);
    }
  }
  return { longestWin, longestLose };
}

/**
 * Client/server-safe deep stats from the user's own positions.
 * Never references internal platform selection thresholds.
 */
export function buildPortfolioDeepStats(
  positions: PortfolioInsightPosition[]
): PortfolioDeepStats {
  const open = positions.filter((p) => p.status === "open");
  const settled = positions
    .filter((p) => p.status === "settled")
    .slice()
    .sort((a, b) => {
      const ta = a.settledAt ? Date.parse(a.settledAt) : 0;
      const tb = b.settledAt ? Date.parse(b.settledAt) : 0;
      return ta - tb;
    });

  const stakes = positions
    .filter((p) => p.status === "open" || p.status === "settled")
    .map((p) => Number(p.stake))
    .filter((n) => Number.isFinite(n) && n > 0);

  const openOdds = open
    .map((p) => Number(p.bookOdds))
    .filter((n) => Number.isFinite(n) && n > 1);
  const settledOdds = settled
    .map((p) => Number(p.bookOdds))
    .filter((n) => Number.isFinite(n) && n > 1);

  let grossWin = 0;
  let grossLoss = 0;
  for (const row of settled) {
    const pnl = Number(row.pnl) || 0;
    if (pnl > 0) grossWin += pnl;
    else if (pnl < 0) grossLoss += Math.abs(pnl);
  }

  const expectancy = mean(
    settled.map((r) => Number(r.pnl) || 0).filter((n) => Number.isFinite(n))
  );

  let peak = 0;
  let equity = 0;
  let maxDd = 0;
  for (const row of settled) {
    equity += Number(row.pnl) || 0;
    peak = Math.max(peak, equity);
    maxDd = Math.max(maxDd, peak - equity);
  }

  const streaks = streakStats(settled.map((r) => r.hit === true));

  const familyCounts = new Map<string, number>();
  for (const row of positions) {
    if (row.status === "archived") continue;
    const key = row.family?.trim() || "Other";
    familyCounts.set(key, (familyCounts.get(key) ?? 0) + 1);
  }
  const activeN = [...familyCounts.values()].reduce((s, n) => s + n, 0);
  let topFamily: string | null = null;
  let topCount = 0;
  for (const [k, n] of familyCounts) {
    if (n > topCount) {
      topCount = n;
      topFamily = k;
    }
  }

  return {
    avgStake: mean(stakes),
    avgOddsOpen: mean(openOdds),
    avgOddsSettled: mean(settledOdds),
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
    expectancy,
    maxDrawdownStake: settled.length ? maxDd : null,
    longestWinStreak: streaks.longestWin,
    longestLoseStreak: streaks.longestLose,
    concentrationTopFamily:
      activeN > 0 && topFamily ? topCount / activeN : null,
    concentrationTopFamilyLabel: topFamily,
  };
}

export function buildPortfolioInsightsBundle(input: {
  platform: BenchmarkAggregate;
  you: BenchmarkAggregate;
  positions: PortfolioInsightPosition[];
  byFamily?: SuggestionBucket[];
  byLeague?: SuggestionBucket[];
  byBookmaker?: SuggestionBucket[];
}): {
  deep: PortfolioDeepStats;
  suggestions: BenchmarkSuggestion[];
  deltas: {
    hitRate: number | null;
    roi: number | null;
    avgOdds: number | null;
  };
} {
  const deep = buildPortfolioDeepStats(input.positions);
  const suggestions = buildBenchmarkSuggestions({
    platform: input.platform,
    you: input.you,
    byFamily: input.byFamily,
    byLeague: input.byLeague,
    byBookmaker: input.byBookmaker,
  });

  if (
    deep.concentrationTopFamily != null &&
    deep.concentrationTopFamily >= 0.55 &&
    deep.concentrationTopFamilyLabel &&
    !suggestions.some((s) => s.id === "concentration")
  ) {
    suggestions.unshift({
      id: "concentration",
      title: "Book is concentrated",
      detail: `${Math.round(deep.concentrationTopFamily * 100)}% of your active bets sit in ${deep.concentrationTopFamilyLabel}. Spreading across a few families can reduce correlated misses.`,
      tone: "watch",
    });
  }

  if (
    deep.longestLoseStreak >= 4 &&
    !suggestions.some((s) => s.id === "lose-streak")
  ) {
    suggestions.unshift({
      id: "lose-streak",
      title: "Cooling-off after a cold streak",
      detail: `You logged a ${deep.longestLoseStreak}-bet losing streak in this sample. Cap stake size until the next wins land, then reassess.`,
      tone: "watch",
    });
  }

  return {
    deep,
    suggestions: suggestions.slice(0, 5),
    deltas: {
      hitRate:
        input.you.hitRate != null && input.platform.hitRate != null
          ? input.you.hitRate - input.platform.hitRate
          : null,
      roi:
        input.you.roi != null && input.platform.roi != null
          ? input.you.roi - input.platform.roi
          : null,
      avgOdds:
        input.you.avgOdds != null && input.platform.avgOdds != null
          ? input.you.avgOdds - input.platform.avgOdds
          : null,
    },
  };
}
