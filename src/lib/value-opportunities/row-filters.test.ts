import { describe, expect, it } from "vitest";
import {
  DEFAULT_VALUE_FILTERS,
  parseBankrollEuros,
  parseLocaleNumber,
  rowMatchesFilters,
  sanitizeDecimalInput,
  type ValueOpportunityFiltersState,
} from "./row-filters";

const baseRow = {
  modelProb: 0.5,
  fairOdds: 2,
  bookOdds: 2.2,
  modelEdgePct: 10,
  histEdgePct: 6,
  confidence: { tier: "strong" as const, n: 40 },
  kelly: { fraction: 0.04 },
};

describe("rowMatchesFilters", () => {
  it("passes with default filters", () => {
    expect(rowMatchesFilters(baseRow, DEFAULT_VALUE_FILTERS)).toBe(true);
  });

  it("filters by confidence tier (OR)", () => {
    const filters: ValueOpportunityFiltersState = {
      ...DEFAULT_VALUE_FILTERS,
      tiers: ["moderate", "weak"],
    };
    expect(rowMatchesFilters(baseRow, filters)).toBe(false);
    expect(
      rowMatchesFilters(
        { ...baseRow, confidence: { tier: "moderate", n: 10 } },
        filters
      )
    ).toBe(true);
  });

  it("filters by hist edge preset", () => {
    const filters: ValueOpportunityFiltersState = {
      ...DEFAULT_VALUE_FILTERS,
      histEdge: "gte8",
    };
    expect(rowMatchesFilters(baseRow, filters)).toBe(false);
    expect(rowMatchesFilters({ ...baseRow, histEdgePct: 9 }, filters)).toBe(
      true
    );
  });

  it("filters by model odds range", () => {
    const filters: ValueOpportunityFiltersState = {
      ...DEFAULT_VALUE_FILTERS,
      modelOddsMin: "2.1",
      modelOddsMax: "3",
    };
    // modelProb 0.5 → odds 2.0
    expect(rowMatchesFilters(baseRow, filters)).toBe(false);
    expect(rowMatchesFilters({ ...baseRow, modelProb: 0.4 }, filters)).toBe(
      true
    );
  });

  it("requires book odds when toggled", () => {
    const filters: ValueOpportunityFiltersState = {
      ...DEFAULT_VALUE_FILTERS,
      requireBookOdds: true,
    };
    expect(rowMatchesFilters({ ...baseRow, bookOdds: null }, filters)).toBe(
      false
    );
  });

  it("parses bankroll euros with fallback", () => {
    expect(parseBankrollEuros("250")).toBe(250);
    expect(parseBankrollEuros("")).toBe(100);
    expect(parseBankrollEuros("0")).toBe(100);
    expect(parseBankrollEuros("abc")).toBe(100);
    expect(parseBankrollEuros("100,5")).toBe(100.5);
  });

  it("filters by comma decimal odds", () => {
    const filters: ValueOpportunityFiltersState = {
      ...DEFAULT_VALUE_FILTERS,
      modelOddsMin: "2,1",
      modelOddsMax: "3,0",
    };
    // modelProb 0.5 → odds 2.0
    expect(rowMatchesFilters(baseRow, filters)).toBe(false);
    expect(rowMatchesFilters({ ...baseRow, modelProb: 0.4 }, filters)).toBe(
      true
    );
  });

  it("parses comma and dot decimals", () => {
    expect(parseLocaleNumber("1,4")).toBe(1.4);
    expect(parseLocaleNumber("1.4")).toBe(1.4);
    expect(parseLocaleNumber("1,")).toBe(1);
    expect(sanitizeDecimalInput("1,4")).toBe("1,4");
    expect(sanitizeDecimalInput("1.4.2")).toBe("1.42");
    expect(sanitizeDecimalInput("-3,5", { allowNegative: true })).toBe("-3,5");
  });

  it("filters by reliability score range", () => {
    const filters: ValueOpportunityFiltersState = {
      ...DEFAULT_VALUE_FILTERS,
      reliabilityMin: "70",
    };
    expect(
      rowMatchesFilters({ ...baseRow, reliabilityScore: 60 }, filters)
    ).toBe(false);
    expect(
      rowMatchesFilters({ ...baseRow, reliabilityScore: 75 }, filters)
    ).toBe(true);
  });

  it("filters by action (OR)", () => {
    const filters: ValueOpportunityFiltersState = {
      ...DEFAULT_VALUE_FILTERS,
      actions: ["bet", "watch"],
    };
    expect(
      rowMatchesFilters({ ...baseRow, action: { action: "pass" } }, filters)
    ).toBe(false);
    expect(
      rowMatchesFilters({ ...baseRow, action: { action: "bet" } }, filters)
    ).toBe(true);
    expect(rowMatchesFilters({ ...baseRow, action: null }, filters)).toBe(
      false
    );
  });

  it("requires at least one selected signal", () => {
    const filters: ValueOpportunityFiltersState = {
      ...DEFAULT_VALUE_FILTERS,
      signals: ["kelly_positive", "has_history"],
    };
    expect(rowMatchesFilters(baseRow, filters)).toBe(true);
    expect(
      rowMatchesFilters(
        {
          ...baseRow,
          confidence: { tier: "none", n: 0 },
          kelly: { fraction: 0 },
        },
        filters
      )
    ).toBe(false);
  });
});
