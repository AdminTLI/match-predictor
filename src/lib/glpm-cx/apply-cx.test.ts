import { describe, expect, it } from "vitest";
import { applyCxToXg } from "./apply-cx";

describe("applyCxToXg mean-preserve", () => {
  it("preserves total expected goals when context dampens both sides", () => {
    const baseHome = 1.4;
    const baseAway = 1.1;
    const result = applyCxToXg({
      homeXg: baseHome,
      awayXg: baseAway,
      home: {
        restDays: 2,
        travelKm: 0,
        lineupMult: 1,
      },
      away: {
        restDays: 2,
        travelKm: 800,
        lineupMult: 1,
      },
    });
    const baseTotal = baseHome + baseAway;
    const cxTotal = result.homeXg + result.awayXg;
    expect(Math.abs(cxTotal - baseTotal)).toBeLessThan(1e-6);
    // Share should still favor home after dampers + renormalize.
    expect(result.homeXg).toBeGreaterThan(result.awayXg);
  });

  it("lets lineup change total expected goals after mean-preserve", () => {
    const result = applyCxToXg({
      homeXg: 1.4,
      awayXg: 1.1,
      home: {
        restDays: 7,
        travelKm: 0,
        lineupMult: 0.9,
      },
      away: {
        restDays: 7,
        travelKm: 0,
        lineupMult: 1,
      },
    });
    expect(result.homeXg + result.awayXg).toBeLessThan(1.4 + 1.1 - 0.05);
    expect(result.homeXg).toBeCloseTo(1.4 * 0.9, 5);
    expect(result.awayXg).toBeCloseTo(1.1, 5);
  });

  it("has no weather step in the club context waterfall", () => {
    const side = { restDays: 7, travelKm: 0, lineupMult: 1 };
    const result = applyCxToXg({ homeXg: 1.4, awayXg: 1.1, home: side, away: side });
    const names = [...result.home.steps, ...result.away.steps].map((step) => step.name);
    expect(names.some((name) => /weather/i.test(name))).toBe(false);
  });
});
