import {
  PLATFORM_BENCHMARK_OVR_MIN,
  PLATFORM_BENCHMARK_RELIABILITY_MIN,
} from "@/lib/benchmark/constants";

export type QualifiableValueRow = {
  ovrScore: number | null | undefined;
  reliabilityScore: number | null | undefined;
  bookOdds: number | null | undefined;
};

/**
 * Platform benchmark qualification: OVR ≥ 70, Reliability ≥ 60, priced market.
 */
export function qualifiesForPlatformBenchmark(
  row: QualifiableValueRow
): boolean {
  const ovr = row.ovrScore;
  const rel = row.reliabilityScore;
  const odds = row.bookOdds;
  if (ovr == null || !Number.isFinite(ovr)) return false;
  if (rel == null || !Number.isFinite(rel)) return false;
  if (odds == null || !Number.isFinite(odds) || odds <= 1) return false;
  return (
    ovr >= PLATFORM_BENCHMARK_OVR_MIN &&
    rel >= PLATFORM_BENCHMARK_RELIABILITY_MIN
  );
}
