import { describe, expect, it } from "vitest";
import { qualifiesForPlatformBenchmark } from "@/lib/benchmark/qualify";

describe("qualifiesForPlatformBenchmark", () => {
  it("accepts boundary OVR 70 and Reliability 60 with priced odds", () => {
    expect(
      qualifiesForPlatformBenchmark({
        ovrScore: 70,
        reliabilityScore: 60,
        bookOdds: 1.8,
      })
    ).toBe(true);
  });

  it("rejects below thresholds", () => {
    expect(
      qualifiesForPlatformBenchmark({
        ovrScore: 69.9,
        reliabilityScore: 60,
        bookOdds: 1.8,
      })
    ).toBe(false);
    expect(
      qualifiesForPlatformBenchmark({
        ovrScore: 70,
        reliabilityScore: 59.9,
        bookOdds: 1.8,
      })
    ).toBe(false);
  });

  it("rejects null ovr or missing / invalid book odds", () => {
    expect(
      qualifiesForPlatformBenchmark({
        ovrScore: null,
        reliabilityScore: 80,
        bookOdds: 2,
      })
    ).toBe(false);
    expect(
      qualifiesForPlatformBenchmark({
        ovrScore: 80,
        reliabilityScore: 80,
        bookOdds: null,
      })
    ).toBe(false);
    expect(
      qualifiesForPlatformBenchmark({
        ovrScore: 80,
        reliabilityScore: 80,
        bookOdds: 1,
      })
    ).toBe(false);
  });
});
