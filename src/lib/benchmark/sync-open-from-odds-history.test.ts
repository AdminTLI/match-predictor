import { describe, expect, it } from "vitest";
import { qualifiesForPlatformBenchmark } from "@/lib/benchmark/qualify";
import { computeOvrSafety } from "@/lib/value-opportunities/ovr-safety";

/**
 * Documents the overnight odds-move case: a price that cleared the gate
 * yesterday still counts even if today's shorter price no longer does.
 */
describe("historical odds qualification", () => {
  it("qualifies on earlier longer odds but not on later shorter odds", () => {
    const modelProb = 0.6;
    const yesterday = computeOvrSafety({ modelProb, bookOdds: 2.5 });
    const today = computeOvrSafety({ modelProb, bookOdds: 1.6 });

    expect(yesterday.ovrScore).toBeGreaterThanOrEqual(70);
    expect(today.ovrScore ?? 0).toBeLessThan(70);

    expect(
      qualifiesForPlatformBenchmark({
        ovrScore: yesterday.ovrScore,
        reliabilityScore: 70,
        bookOdds: 2.5,
      })
    ).toBe(true);

    expect(
      qualifiesForPlatformBenchmark({
        ovrScore: today.ovrScore,
        reliabilityScore: 70,
        bookOdds: 1.6,
      })
    ).toBe(false);
  });
});
