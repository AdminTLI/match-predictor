import { describe, expect, it } from "vitest";
import { buildValueBoardCandidates } from "@/lib/value-opportunities/board-load";

/** 0-5 goals with mass on every cell so EH/AH home/draw/away all survive the >0 filter. */
function denseScoreMatrix(size = 6): number[][] {
  const cell = 1 / (size * size);
  return Array.from({ length: size }, () => Array.from({ length: size }, () => cell));
}

describe("buildValueBoardCandidates handicap labels", () => {
  const base = {
    homeWin: 0.55,
    draw: 0.25,
    awayWin: 0.2,
    bttsYes: 0.5,
    bttsNo: 0.5,
    overUnder: {},
    scoreMatrix: denseScoreMatrix(),
    homeLabel: "Liverpool",
    awayLabel: "Sunderland",
  };

  it("mirrors EH away lines with a signed tag (home -2 → away +2)", () => {
    const cands = buildValueBoardCandidates(base);
    const byId = Object.fromEntries(cands.map((c) => [c.id, c.market]));

    expect(byId["eh--2-h"]).toBe("Liverpool EH -2.0");
    expect(byId["eh--2-d"]).toBe("Draw EH -2.0");
    expect(byId["eh--2-a"]).toBe("Sunderland EH +2.0");

    expect(byId["eh-1-h"]).toBe("Liverpool EH +1.0");
    expect(byId["eh-1-a"]).toBe("Sunderland EH -1.0");
  });

  it("mirrors AH away lines with a signed tag (home -1.5 → away +1.5)", () => {
    const cands = buildValueBoardCandidates(base);
    const byId = Object.fromEntries(cands.map((c) => [c.id, c.market]));

    expect(byId["ah-home--1.5"]).toBe("Liverpool AH -1.5");
    expect(byId["ah-away--1.5"]).toBe("Sunderland AH +1.5");

    expect(byId["ah-home-0.5"]).toBe("Liverpool AH +0.5");
    expect(byId["ah-away-0.5"]).toBe("Sunderland AH -0.5");
  });
});
