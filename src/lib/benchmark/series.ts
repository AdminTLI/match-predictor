export type BenchmarkSeriesPoint = {
  /** ISO date (YYYY-MM-DD) bucket. */
  date: string;
  platformCumRoi: number | null;
  youCumRoi: number | null;
  platformHitRate: number | null;
  youHitRate: number | null;
};

type SettledPoint = {
  settled_at: string | null;
  hit: boolean | null;
  pnl: number | null;
  stake: number | null;
};

function dayKey(iso: string | null): string | null {
  if (!iso || iso.length < 10) return null;
  return iso.slice(0, 10);
}

function cumStats(rows: SettledPoint[]): Map<
  string,
  { cumRoi: number; hitRate: number; stake: number; pnl: number; hits: number; n: number }
> {
  const sorted = [...rows]
    .filter((r) => dayKey(r.settled_at))
    .sort((a, b) =>
      String(a.settled_at).localeCompare(String(b.settled_at))
    );

  const byDay = new Map<string, SettledPoint[]>();
  for (const row of sorted) {
    const d = dayKey(row.settled_at)!;
    const list = byDay.get(d) ?? [];
    list.push(row);
    byDay.set(d, list);
  }

  const out = new Map<
    string,
    { cumRoi: number; hitRate: number; stake: number; pnl: number; hits: number; n: number }
  >();
  let stake = 0;
  let pnl = 0;
  let hits = 0;
  let n = 0;
  for (const date of [...byDay.keys()].sort()) {
    for (const row of byDay.get(date)!) {
      stake += Number(row.stake) || 0;
      pnl += Number(row.pnl) || 0;
      n += 1;
      if (row.hit) hits += 1;
    }
    out.set(date, {
      cumRoi: stake > 0 ? pnl / stake : 0,
      hitRate: n > 0 ? hits / n : 0,
      stake,
      pnl,
      hits,
      n,
    });
  }
  return out;
}

export type CumulativeRoiPoint = {
  /** ISO date (YYYY-MM-DD) bucket. */
  date: string;
  cumRoi: number;
};

/** Daily cumulative ROI for a single set of settled rows. */
export function buildCumulativeRoiSeries(
  settled: SettledPoint[]
): CumulativeRoiPoint[] {
  return [...cumStats(settled)].map(([date, stats]) => ({
    date,
    cumRoi: stats.cumRoi,
  }));
}

/** Build aligned daily cumulative ROI / hit-rate series for charting. */
export function buildBenchmarkCompareSeries(
  platformSettled: SettledPoint[],
  youSettled: SettledPoint[]
): BenchmarkSeriesPoint[] {
  const platform = cumStats(platformSettled);
  const you = cumStats(youSettled);
  const dates = [...new Set([...platform.keys(), ...you.keys()])].sort();
  if (!dates.length) return [];

  let lastP: number | null = null;
  let lastY: number | null = null;
  let lastPh: number | null = null;
  let lastYh: number | null = null;

  return dates.map((date) => {
    const p = platform.get(date);
    const y = you.get(date);
    if (p) {
      lastP = p.cumRoi;
      lastPh = p.hitRate;
    }
    if (y) {
      lastY = y.cumRoi;
      lastYh = y.hitRate;
    }
    return {
      date,
      platformCumRoi: lastP,
      youCumRoi: lastY,
      platformHitRate: lastPh,
      youHitRate: lastYh,
    };
  });
}
