import {
  PLATFORM_BENCHMARK_OVR_MIN,
  PLATFORM_BENCHMARK_RELIABILITY_MIN,
} from "@/lib/benchmark/constants";

export const ADMIN_RELIABILITY_LANES = [60, 70] as const;

export type AdminReliabilityMin = (typeof ADMIN_RELIABILITY_LANES)[number];

export const DEFAULT_ADMIN_RELIABILITY_MIN: AdminReliabilityMin =
  PLATFORM_BENCHMARK_RELIABILITY_MIN as AdminReliabilityMin;

export const ADMIN_OVR_MIN = PLATFORM_BENCHMARK_OVR_MIN;

export function isAdminReliabilityMin(
  value: number
): value is AdminReliabilityMin {
  return (ADMIN_RELIABILITY_LANES as readonly number[]).includes(value);
}

export function parseAdminReliabilityMin(
  raw: string | null | undefined
): AdminReliabilityMin {
  const n = Number(raw);
  if (Number.isFinite(n) && isAdminReliabilityMin(n)) return n;
  return DEFAULT_ADMIN_RELIABILITY_MIN;
}

export function passesAdminLane(
  row: { ovr_score?: number | null; reliability_score?: number | null },
  reliabilityMin: AdminReliabilityMin
): boolean {
  const ovr = Number(row.ovr_score);
  const rel = Number(row.reliability_score);
  return (
    Number.isFinite(ovr) &&
    ovr >= ADMIN_OVR_MIN &&
    Number.isFinite(rel) &&
    rel >= reliabilityMin
  );
}
