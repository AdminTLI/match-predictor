import { describe, expect, it } from "vitest";
import { parseHandicapFromUkey } from "@/lib/oddsportal/client";
import { parseDatToRowLines } from "@/lib/oddsportal/parse-markets";
import type { DatBackEntry } from "@/lib/oddsportal/client";

const names = { "16": "bet365", "27": "Unibet" };

function grid(home: number, away: number, draw?: number): DatBackEntry {
  const odds: Record<string, Record<string, number>> = {
    "16": { "0": home, "1": away },
  };
  if (draw != null) odds["16"]["2"] = draw;
  return {
    outcomeId: { "0": "h", "1": "a", "2": "d" },
    odds,
  };
}

describe("parseHandicapFromUkey", () => {
  it("keeps the sign on OddsPortal --N keys", () => {
    expect(parseHandicapFromUkey("E-5--0.5-0")).toBe(-0.5);
    expect(parseHandicapFromUkey("E-12--1-0")).toBe(-1);
    expect(parseHandicapFromUkey("E-5-0.5-0")).toBe(0.5);
  });
});

describe("parseDatToRowLines handicaps", () => {
  it("maps AH both sides onto the home-perspective row id", () => {
    const back: Record<string, DatBackEntry> = {
      "E-5--0.5-0": { ...grid(1.95, 1.87), handicap: "-0.5" },
      "E-5-0.5-0": { ...grid(1.7, 2.2), handicap: "0.5" },
    };
    const byId = Object.fromEntries(
      parseDatToRowLines(back, 5, names).map((r) => [r.rowId, r.price])
    );
    expect(byId["ah-home--0.5"]).toBe(1.95);
    expect(byId["ah-away--0.5"]).toBe(1.87);
    expect(byId["ah-home-0.5"]).toBe(1.7);
    expect(byId["ah-away-0.5"]).toBe(2.2);
    expect(byId["ah-away---0.5"]).toBeUndefined();
  });

  it("maps negative European handicap lines from the ukey", () => {
    const back: Record<string, DatBackEntry> = {
      "E-12--1-0": {
        outcomeId: { "0": "h", "1": "d", "2": "a" },
        odds: { "16": { "0": 3.1, "1": 4.2, "2": 1.91 } },
      },
    };
    const byId = Object.fromEntries(
      parseDatToRowLines(back, 12, names).map((r) => [r.rowId, r.price])
    );
    expect(byId["eh--1-h"]).toBe(3.1);
    expect(byId["eh--1-d"]).toBe(4.2);
    expect(byId["eh--1-a"]).toBe(1.91);
  });
});
