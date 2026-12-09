import type { BenchmarkAggregate } from "@/lib/benchmark/aggregate";

export type BenchmarkSuggestion = {
  id: string;
  title: string;
  detail: string;
  tone: "neutral" | "positive" | "watch";
};

export type SuggestionBucket = {
  key: string;
  label: string;
  count: number;
  pnl: number;
  hitRate: number | null;
};

/**
 * Research-only coaching tips. Never mention internal selection thresholds.
 */
export function buildBenchmarkSuggestions(input: {
  platform: BenchmarkAggregate;
  you: BenchmarkAggregate;
  byFamily?: SuggestionBucket[];
  byLeague?: SuggestionBucket[];
  byBookmaker?: SuggestionBucket[];
}): BenchmarkSuggestion[] {
  const out: BenchmarkSuggestion[] = [];
  const { platform: p, you: y } = input;

  if (y.settled < 8) {
    out.push({
      id: "sample-size",
      title: "Build a clearer sample",
      detail:
        "You have few settled results in this window. Treat short stretches as noise and compare again after more settlements land.",
      tone: "neutral",
    });
  }

  if (
    y.hitRate != null &&
    p.hitRate != null &&
    y.settled >= 5 &&
    p.settled >= 5 &&
    y.hitRate + 0.08 < p.hitRate
  ) {
    out.push({
      id: "hit-gap",
      title: "Hit rate trails the platform",
      detail:
        "Your win rate is behind the platform benchmark in this window. Prefer clearer model edges and avoid stacking thin longshots in the same slate.",
      tone: "watch",
    });
  }

  if (
    y.hitRate != null &&
    p.hitRate != null &&
    y.settled >= 5 &&
    y.hitRate > p.hitRate + 0.05
  ) {
    out.push({
      id: "hit-lead",
      title: "Hit rate is ahead",
      detail:
        "Your selection hit rate beats the platform benchmark here. Keep the same discipline on stake sizing so variance does not erase the edge.",
      tone: "positive",
    });
  }

  if (
    y.avgOdds != null &&
    p.avgOdds != null &&
    y.settled + y.openCount >= 5 &&
    y.avgOdds > p.avgOdds * 1.25
  ) {
    out.push({
      id: "odds-long",
      title: "You are taking longer prices",
      detail: `Your average odds (${y.avgOdds.toFixed(2)}) sit well above the platform average (${p.avgOdds.toFixed(2)}). Longer prices raise variance - mix in shorter, higher-confidence lines if the drawdown feels sharp.`,
      tone: "watch",
    });
  }

  if (
    y.avgOdds != null &&
    p.avgOdds != null &&
    y.settled + y.openCount >= 5 &&
    y.avgOdds < p.avgOdds * 0.85
  ) {
    out.push({
      id: "odds-short",
      title: "You are on shorter prices",
      detail: `Your average odds (${y.avgOdds.toFixed(2)}) are shorter than the platform average (${p.avgOdds.toFixed(2)}). That can stabilize results, but make sure the price still clears a meaningful edge versus the model.`,
      tone: "neutral",
    });
  }

  if (y.roi != null && p.roi != null && y.settled >= 5 && y.roi + 0.15 < p.roi) {
    out.push({
      id: "roi-gap",
      title: "ROI lag versus benchmark",
      detail:
        "Settled return trails the platform ledger in this window. Review losing clusters by league and market family before increasing stake size.",
      tone: "watch",
    });
  }

  const families = (input.byFamily ?? []).filter(
    (b) => b.count >= 3 && b.hitRate != null
  );
  const worstFamily = [...families].sort(
    (a, b) => (a.hitRate ?? 1) - (b.hitRate ?? 1)
  )[0];
  if (worstFamily && (worstFamily.hitRate ?? 1) < 0.35) {
    out.push({
      id: "family-weak",
      title: `Soft spot: ${worstFamily.label}`,
      detail: `${worstFamily.label} is dragging your hit rate (n=${worstFamily.count}). Dial that family back until the sample improves, or size smaller there.`,
      tone: "watch",
    });
  }

  const bestFamily = [...families].sort(
    (a, b) => (b.hitRate ?? 0) - (a.hitRate ?? 0)
  )[0];
  if (
    bestFamily &&
    (bestFamily.hitRate ?? 0) >= 0.55 &&
    bestFamily.count >= 4
  ) {
    out.push({
      id: "family-strong",
      title: `Strength: ${bestFamily.label}`,
      detail: `${bestFamily.label} is one of your cleaner families in this book. Keep process notes on why those selections work so you can repeat them.`,
      tone: "positive",
    });
  }

  const books = (input.byBookmaker ?? []).filter((b) => b.count >= 3);
  if (books.length >= 2) {
    const sorted = [...books].sort(
      (a, b) => (b.hitRate ?? 0) - (a.hitRate ?? 0)
    );
    const best = sorted[0]!;
    const worst = sorted[sorted.length - 1]!;
    if (
      best.hitRate != null &&
      worst.hitRate != null &&
      best.hitRate - worst.hitRate >= 0.2
    ) {
      out.push({
        id: "book-spread",
        title: "Bookmaker results diverge",
        detail: `${best.label} is outperforming ${worst.label} in your settled sample. Check whether price quality or market mix differs before blaming variance alone.`,
        tone: "neutral",
      });
    }
  }

  const leagues = (input.byLeague ?? []).filter(
    (b) => b.count >= 3 && b.hitRate != null
  );
  const worstLeague = [...leagues].sort(
    (a, b) => (a.hitRate ?? 1) - (b.hitRate ?? 1)
  )[0];
  if (worstLeague && (worstLeague.hitRate ?? 1) < 0.3) {
    out.push({
      id: "league-weak",
      title: `League drag: ${worstLeague.label}`,
      detail: `${worstLeague.label} has been a soft pocket in your book. Consider stricter filters there or wait for better prices.`,
      tone: "watch",
    });
  }

  if (y.openCount > 0 && y.settled === 0) {
    out.push({
      id: "open-only",
      title: "Waiting on settlements",
      detail:
        "You have open positions but no settled results in this window yet. Revisit the benchmark after those matches finish.",
      tone: "neutral",
    });
  }

  if (!out.length) {
    out.push({
      id: "steady",
      title: "Stay process-first",
      detail:
        "No sharp red flags in this window. Keep logging stakes and prices consistently so the next review stays comparable.",
      tone: "positive",
    });
  }

  return out.slice(0, 5);
}
