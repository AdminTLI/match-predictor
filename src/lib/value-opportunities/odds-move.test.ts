import { describe, expect, it } from "vitest";
import {
  computeFilterAwareOddsDelta,
  findFirstQualifyingOdds,
  projectValueRowAtOdds,
} from "@/lib/value-opportunities/odds-move";
import { DEFAULT_VALUE_FILTERS } from "@/lib/value-opportunities/row-filters";
import type { ConfidenceLookup } from "@/lib/value-opportunities/confidence-layer";

const confidence: ConfidenceLookup = {
  marketKey: "win_probability:home",
  tier: "moderate",
  n: 40,
  historicalHitRate: 0.62,
  avgPred: 0.6,
  wilsonLow: 0.5,
  binLabel: "55-65%",
};

const baseRow = {
  rowId: "1x2-home",
  leagueSmId: 8,
  modelProb: 0.62,
  fairOdds: 1 / 0.62,
  reliabilityScore: 65,
  confidence,
  bookOdds: 2.1,
  oddsHistory: [
    { decimalOdds: 1.85, capturedAt: "2026-12-10T06:00:00.000Z" },
    { decimalOdds: 1.95, capturedAt: "2026-12-10T10:00:00.000Z" },
    { decimalOdds: 2.05, capturedAt: "2026-12-10T14:00:00.000Z" },
    { decimalOdds: 2.1, capturedAt: "2026-12-10T17:00:00.000Z" },
  ],
};

describe("projectValueRowAtOdds", () => {
  it("recomputes OVR and model edge at the historical price", () => {
    const short = projectValueRowAtOdds(baseRow, 1.7, 100);
    const long = projectValueRowAtOdds(baseRow, 2.2, 100);
    expect(short.ovrScore ?? 0).toBeLessThan(long.ovrScore ?? 0);
    expect(short.modelEdgePct ?? 0).toBeLessThan(long.modelEdgePct ?? 0);
  });
});

describe("findFirstQualifyingOdds / computeFilterAwareOddsDelta", () => {
  it("uses the earliest history point when only requireBookOdds is set", () => {
    const filters = {
      ...DEFAULT_VALUE_FILTERS,
      requireBookOdds: true,
    };
    expect(
      findFirstQualifyingOdds({
        row: baseRow,
        history: baseRow.oddsHistory,
        filters,
      })
    ).toBe(1.85);
    expect(
      computeFilterAwareOddsDelta({ row: baseRow, filters })
    ).toBeCloseTo(2.1 - 1.85, 5);
  });

  it("starts Move from the first price that clears OVR/Rel gates", () => {
    const filters = {
      ...DEFAULT_VALUE_FILTERS,
      requireBookOdds: true,
      ovrMin: "70",
      reliabilityMin: "60",
    };
    const first = findFirstQualifyingOdds({
      row: baseRow,
      history: baseRow.oddsHistory,
      filters,
    });
    expect(first).toBe(2.05);
    expect(
      computeFilterAwareOddsDelta({ row: baseRow, filters })
    ).toBeCloseTo(2.1 - 2.05, 5);
  });

  it("returns null when no historical price would have passed", () => {
    const filters = {
      ...DEFAULT_VALUE_FILTERS,
      requireBookOdds: true,
      ovrMin: "99",
      reliabilityMin: "60",
    };
    // Even current 2.10 may not hit OVR 99 - use a tight max odds too.
    const tight = {
      ...filters,
      marketOddsMax: "1.50",
    };
    expect(
      computeFilterAwareOddsDelta({
        row: { ...baseRow, bookOdds: 1.4, oddsHistory: baseRow.oddsHistory },
        filters: tight,
      })
    ).toBeNull();
  });
});
