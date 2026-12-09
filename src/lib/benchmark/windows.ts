export const BENCHMARK_WINDOWS = ["1d", "1w", "1m", "6m", "1y"] as const;

export type BenchmarkWindow = (typeof BENCHMARK_WINDOWS)[number];

export const DEFAULT_BENCHMARK_WINDOW: BenchmarkWindow = "1w";

const WINDOW_MS: Record<BenchmarkWindow, number> = {
  "1d": 24 * 60 * 60 * 1000,
  "1w": 7 * 24 * 60 * 60 * 1000,
  "1m": 30 * 24 * 60 * 60 * 1000,
  "6m": 180 * 24 * 60 * 60 * 1000,
  "1y": 365 * 24 * 60 * 60 * 1000,
};

export function isBenchmarkWindow(value: string): value is BenchmarkWindow {
  return (BENCHMARK_WINDOWS as readonly string[]).includes(value);
}

export function parseBenchmarkWindow(
  raw: string | null | undefined
): BenchmarkWindow {
  if (raw && isBenchmarkWindow(raw)) return raw;
  return DEFAULT_BENCHMARK_WINDOW;
}

export function benchmarkWindowRange(
  window: BenchmarkWindow,
  now: Date = new Date()
): { from: Date; to: Date; fromIso: string; toIso: string } {
  const to = now;
  const from = new Date(to.getTime() - WINDOW_MS[window]);
  return {
    from,
    to,
    fromIso: from.toISOString(),
    toIso: to.toISOString(),
  };
}

/** True when settledAt falls in [from, to] (inclusive). */
export function settledAtInWindow(
  settledAt: string | null | undefined,
  fromIso: string,
  toIso: string
): boolean {
  if (!settledAt) return false;
  return settledAt >= fromIso && settledAt <= toIso;
}
