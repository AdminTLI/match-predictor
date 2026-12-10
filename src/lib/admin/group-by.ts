import {
  buildBenchmarkAggregate,
  type BenchmarkAggregate,
} from "@/lib/benchmark/aggregate";

export type AdminBreakdownRow = BenchmarkAggregate & {
  key: string;
  label: string;
};

type RowLike = {
  status: string;
  hit: boolean | null;
  pnl: number | null;
  stake: number | null;
  book_odds?: number | null;
  settled_at?: string | null;
};

/**
 * Group settled/open rows by a string key and aggregate hit rate / ROI per bucket.
 */
export function groupBenchmarkRows(
  settled: RowLike[],
  open: RowLike[],
  keyOf: (row: RowLike) => string | null | undefined,
  labelOf?: (key: string) => string
): AdminBreakdownRow[] {
  const settledBy = new Map<string, RowLike[]>();
  const openBy = new Map<string, RowLike[]>();

  for (const row of settled) {
    const key = (keyOf(row) ?? "").trim() || "unknown";
    const list = settledBy.get(key) ?? [];
    list.push(row);
    settledBy.set(key, list);
  }
  for (const row of open) {
    const key = (keyOf(row) ?? "").trim() || "unknown";
    const list = openBy.get(key) ?? [];
    list.push(row);
    openBy.set(key, list);
  }

  const keys = [...new Set([...settledBy.keys(), ...openBy.keys()])].sort();
  return keys.map((key) => {
    const s = settledBy.get(key) ?? [];
    const o = openBy.get(key) ?? [];
    const agg = buildBenchmarkAggregate(s, o.length, [...s, ...o]);
    return {
      key,
      label: labelOf?.(key) ?? key,
      ...agg,
    };
  });
}
