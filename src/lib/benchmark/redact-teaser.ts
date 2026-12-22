import type { PlatformTopValuePick } from "@/lib/benchmark/top-value-picks";

export function redactPublicValueTeaser(
  picks: PlatformTopValuePick[]
): PlatformTopValuePick[] {
  return picks.map((pick) => ({
    ...pick,
    marketLabel: "Market",
    family: null,
    ovrScore: 80,
    reliabilityScore: 70,
    combinedScore: 150,
  }));
}
