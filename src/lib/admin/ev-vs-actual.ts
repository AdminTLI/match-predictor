import {
  passesAdminLane,
  type AdminReliabilityMin,
} from "@/lib/admin/reliability-lane";
import {
  adminWindowRange,
  settledAtInAdminWindow,
  type AdminWindow,
} from "@/lib/admin/windows";
import { benchmarkServiceClient } from "@/lib/benchmark/db";

export type EvActualInputRow = {
  settled_at: string | null;
  stake: number | null;
  pnl: number | null;
  model_prob: number | null;
  book_odds: number | null;
  hit?: boolean | null;
  status?: string;
  ovr_score?: number | null;
  reliability_score?: number | null;
};

export type EvActualSeriesPoint = {
  date: string;
  cumExpectedPnl: number;
  cumActualPnl: number;
  n: number;
};

export function rowExpectedPnl(row: {
  stake: number | null;
  model_prob: number | null;
  book_odds: number | null;
}): number | null {
  const stake = Number(row.stake);
  const p = Number(row.model_prob);
  const odds = Number(row.book_odds);
  if (!Number.isFinite(stake) || stake <= 0) return null;
  if (!Number.isFinite(p) || p <= 0 || p >= 1) return null;
  if (!Number.isFinite(odds) || odds <= 1) return null;
  const ev = p * odds - 1;
  return stake * ev;
}

function dayKey(iso: string | null): string | null {
  if (!iso || iso.length < 10) return null;
  return iso.slice(0, 10);
}

/**
 * Cumulative expected P&L (from model_prob × book_odds at settle) vs realized pnl.
 */
export function buildEvVsActualSeries(
  settledRows: EvActualInputRow[]
): EvActualSeriesPoint[] {
  const sorted = [...settledRows]
    .filter((r) => dayKey(r.settled_at))
    .sort((a, b) =>
      String(a.settled_at).localeCompare(String(b.settled_at))
    );

  const byDay = new Map<string, EvActualInputRow[]>();
  for (const row of sorted) {
    const d = dayKey(row.settled_at)!;
    const list = byDay.get(d) ?? [];
    list.push(row);
    byDay.set(d, list);
  }

  const out: EvActualSeriesPoint[] = [];
  let cumExpected = 0;
  let cumActual = 0;
  let n = 0;

  for (const date of [...byDay.keys()].sort()) {
    for (const row of byDay.get(date)!) {
      const expected = rowExpectedPnl(row);
      if (expected != null) cumExpected += expected;
      cumActual += Number(row.pnl) || 0;
      n += 1;
    }
    out.push({
      date,
      cumExpectedPnl: cumExpected,
      cumActualPnl: cumActual,
      n,
    });
  }

  return out;
}

export type EvVsActualPayload = {
  window: AdminWindow;
  reliabilityMin: AdminReliabilityMin;
  from: string | null;
  to: string;
  series: EvActualSeriesPoint[];
  totals: {
    expectedPnl: number;
    actualPnl: number;
    n: number;
  };
};

export async function loadEvVsActual(input: {
  window: AdminWindow;
  reliabilityMin: AdminReliabilityMin;
  now?: Date;
}): Promise<EvVsActualPayload> {
  const range = adminWindowRange(input.window, input.now ?? new Date());
  const client = benchmarkServiceClient();
  if (!client) throw new Error("Database is not configured.");

  const { data, error } = await client
    .from("platform_benchmark_picks")
    .select(
      "settled_at,stake,pnl,model_prob,book_odds,status,ovr_score,reliability_score"
    )
    .eq("status", "settled")
    .gte("ovr_score", 70)
    .gte("reliability_score", input.reliabilityMin);

  if (error) throw new Error(error.message);

  const rows = ((data ?? []) as EvActualInputRow[]).filter(
    (r) =>
      passesAdminLane(r, input.reliabilityMin) &&
      settledAtInAdminWindow(r.settled_at, range.fromIso, range.toIso)
  );

  const series = buildEvVsActualSeries(rows);
  const last = series[series.length - 1];

  return {
    window: input.window,
    reliabilityMin: input.reliabilityMin,
    from: range.fromIso,
    to: range.toIso,
    series,
    totals: {
      expectedPnl: last?.cumExpectedPnl ?? 0,
      actualPnl: last?.cumActualPnl ?? 0,
      n: last?.n ?? 0,
    },
  };
}
