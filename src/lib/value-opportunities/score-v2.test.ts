import { describe, expect, it } from "vitest";
import type { ConfidenceLookup } from "@/lib/value-opportunities/confidence-layer";
import {
  computeReliabilityScore,
  computeValueScore,
} from "@/lib/value-opportunities/score-v2";

function conf(partial: Partial<ConfidenceLookup>): ConfidenceLookup {
  return {
    marketKey: "goals_over_under:over_2.5",
    tier: "moderate",
    historicalHitRate: 0.6,
    n: 20,
    avgPred: 0.62,
    wilsonLow: 0.55,
    binLabel: "60-70",
    ...partial,
  };
}

describe("computeReliabilityScore", () => {
  it("returns 0 when n=0 or tier none", () => {
    expect(computeReliabilityScore(conf({ n: 0, tier: "none" })).reliabilityScore).toBe(
      0
    );
    expect(
      computeReliabilityScore(conf({ n: 5, tier: "none", wilsonLow: 0.7 })).reliabilityScore
    ).toBe(0);
  });

  it("blends wilson low with n-factor (saturates at n=40)", () => {
    // base=70; n=20 → nFactor=0.5 → 0.7*70 + 0.3*70*0.5 = 49 + 10.5 = 59.5 → 60
    const mid = computeReliabilityScore(
      conf({ n: 20, wilsonLow: 0.7, tier: "moderate" })
    );
    expect(mid.reliabilityScore).toBe(60);

    // n=40 → nFactor=1 → 0.7*70 + 0.3*70 = 70
    const sat = computeReliabilityScore(
      conf({ n: 40, wilsonLow: 0.7, tier: "strong" })
    );
    expect(sat.reliabilityScore).toBe(70);

    // n=80 still saturated at 70
    const over = computeReliabilityScore(
      conf({ n: 80, wilsonLow: 0.7, tier: "strong" })
    );
    expect(over.reliabilityScore).toBe(70);
  });
});

describe("computeValueScore", () => {
  it("returns null valueScore without odds but still exposes pUsed", () => {
    const r = computeValueScore({
      modelProb: 0.7,
      bookOdds: null,
      confidence: conf({ n: 0, tier: "none" }),
    });
    expect(r.valueScore).toBeNull();
    expect(r.pUsed).toBeCloseTo(0.7, 4);
  });

  it("scores Edge+EV on hist-shrunk pUsed (lower than raw-model OVR when history is cautious)", () => {
    // Optimistic model, moderate history pulls pUsed down via Wilson cap.
    const confidence = conf({
      tier: "moderate",
      n: 30,
      historicalHitRate: 0.58,
      wilsonLow: 0.55,
    });
    const r = computeValueScore({
      modelProb: 0.75,
      bookOdds: 1.8,
      confidence,
    });
    expect(r.valueScore).not.toBeNull();
    expect(r.pUsed).toBeLessThan(0.75);
    // Toward book: 0.8*0.75 + 0.2*(1/1.8) ≈ 0.6+0.111 = 0.711
    // Shrink: w=30/50=0.6 → 0.6*0.58 + 0.4*0.711 = 0.348+0.284=0.632 → min(0.632, 0.55)=0.55
    expect(r.pUsed).toBeCloseTo(0.55, 3);
  });
});
