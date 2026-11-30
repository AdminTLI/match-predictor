import { describe, expect, it } from "vitest";
import { computeOvrSafety } from "@/lib/value-opportunities/ovr-safety";

describe("computeOvrSafety", () => {
  it("matches spreadsheet Safety = ROUND(modelProb*100)", () => {
    expect(computeOvrSafety({ modelProb: 0.479, bookOdds: null }).safetyScore).toBe(
      48
    );
    expect(computeOvrSafety({ modelProb: 0.627, bookOdds: 2.05 }).safetyScore).toBe(
      63
    );
  });

  it("matches spreadsheet OVR from Edge/EV caps (market prob = 1/odds)", () => {
    // Excel sometimes stores Market Prob separately from 1/odds; we use 1/odds.
    // edge = 0.627 - 1/2.05 ≈ 0.1392; ev ≈ 0.28535
    // min(0.1392/0.2,1)*50 + min(0.28535/0.3,1)*50 ≈ 34.8 + 47.56 → 82
    const r = computeOvrSafety({ modelProb: 0.627, bookOdds: 2.05 });
    expect(r.ovrScore).toBe(82);
    expect(r.ev).toBeCloseTo(0.28535, 4);
  });

  it("zeros OVR when edge and EV are non-positive", () => {
    const r = computeOvrSafety({ modelProb: 0.4, bookOdds: 1.5 });
    expect(r.edgeFrac! < 0 || r.ev! < 0).toBe(true);
    expect(r.ovrScore).toBe(0);
  });
});
