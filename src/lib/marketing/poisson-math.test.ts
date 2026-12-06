import { describe, expect, it } from "vitest";
import { independentPoissonMatch, poissonPmf } from "@/lib/marketing/poisson-math";

describe("poisson-math", () => {
  it("sums near 1 for a unit rate pmf over many k", () => {
    let sum = 0;
    for (let k = 0; k <= 20; k += 1) sum += poissonPmf(k, 1.2);
    expect(sum).toBeGreaterThan(0.999);
    expect(sum).toBeLessThanOrEqual(1.0001);
  });

  it("returns coherent 1X2 shares for equal xG", () => {
    const result = independentPoissonMatch(1.3, 1.3);
    const total = result.homeWin + result.draw + result.awayWin;
    expect(total).toBeGreaterThan(0.999);
    expect(total).toBeLessThanOrEqual(1.0001);
    expect(result.homeWin).toBeCloseTo(result.awayWin, 5);
    expect(result.fairHome).toBeGreaterThan(1);
  });
});
