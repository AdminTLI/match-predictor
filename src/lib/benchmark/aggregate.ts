export type BenchmarkSettledLike = {
  status: string;
  hit: boolean | null;
  pnl: number | null;
  stake: number | null;
  book_odds?: number | null;
  settled_at?: string | null;
};

export type BenchmarkAggregate = {
  settled: number;
  hits: number;
  hitRate: number | null;
  settledStake: number;
  settledPnl: number;
  roi: number | null;
  openCount: number;
  /** Mean book odds across open + settled rows passed in. */
  avgOdds: number | null;
};

function meanOdds(
  rows: Array<{ book_odds?: number | null }>
): number | null {
  let sum = 0;
  let n = 0;
  for (const row of rows) {
    const odds = Number(row.book_odds);
    if (!Number.isFinite(odds) || odds <= 1) continue;
    sum += odds;
    n += 1;
  }
  return n > 0 ? sum / n : null;
}

/**
 * Aggregate hit rate / ROI for settled rows. Open count is passed separately
 * (current opens are not window-filtered).
 * `oddsRows` should be the union of open + settled-in-window rows for avg odds.
 */
export function buildBenchmarkAggregate(
  settledRows: BenchmarkSettledLike[],
  openCount: number,
  oddsRows?: Array<{ book_odds?: number | null }>
): BenchmarkAggregate {
  const settled = settledRows.filter((r) => r.status === "settled");
  const hits = settled.filter((r) => r.hit === true).length;
  const settledStake = settled.reduce((s, r) => s + (Number(r.stake) || 0), 0);
  const settledPnl = settled.reduce((s, r) => s + (Number(r.pnl) || 0), 0);
  return {
    settled: settled.length,
    hits,
    hitRate: settled.length > 0 ? hits / settled.length : null,
    settledStake,
    settledPnl,
    roi: settledStake > 0 ? settledPnl / settledStake : null,
    openCount,
    avgOdds: meanOdds(oddsRows ?? settled),
  };
}
