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
 * Research-only coaching tips from the user's own book. Never reference platform
 * results or internal selection thresholds.
 */
export function buildBenchmarkSuggestions(input: {
  settled: number;
  openCount: number;
  byFamily?: SuggestionBucket[];
  byLeague?: SuggestionBucket[];
  byBookmaker?: SuggestionBucket[];
}): BenchmarkSuggestion[] {
  const out: BenchmarkSuggestion[] = [];

  if (input.settled < 8) {
    out.push({
      id: "sample-size",
      title: "Build a clearer sample",
      detail:
        "You have few settled results so far. Treat short stretches as noise and check back after more settlements land.",
      tone: "neutral",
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

  if (input.openCount > 0 && input.settled === 0) {
    out.push({
      id: "open-only",
      title: "Waiting on settlements",
      detail:
        "You have open positions but no settled results yet. Check back after those matches finish.",
      tone: "neutral",
    });
  }

  if (!out.length) {
    out.push({
      id: "steady",
      title: "Stay process-first",
      detail:
        "No sharp red flags in your book. Keep logging stakes and prices consistently so the next review stays comparable.",
      tone: "positive",
    });
  }

  return out.slice(0, 5);
}
