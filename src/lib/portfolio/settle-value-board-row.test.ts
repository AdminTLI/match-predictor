import { describe, expect, it } from "vitest";
import {
  positionPnl,
  potentialReturn,
  settleValueBoardRow,
} from "@/lib/portfolio/settle-value-board-row";

describe("settleValueBoardRow", () => {
  it("settles 1X2", () => {
    expect(settleValueBoardRow("1x2-home", 2, 1)?.hit).toBe(true);
    expect(settleValueBoardRow("1x2-draw", 1, 1)?.hit).toBe(true);
    expect(settleValueBoardRow("1x2-away", 0, 2)?.hit).toBe(true);
    expect(settleValueBoardRow("1x2-home", 0, 1)?.hit).toBe(false);
  });

  it("settles BTTS", () => {
    expect(settleValueBoardRow("btts-yes", 1, 1)?.hit).toBe(true);
    expect(settleValueBoardRow("btts-no", 2, 0)?.hit).toBe(true);
    expect(settleValueBoardRow("btts-yes", 2, 0)?.hit).toBe(false);
  });

  it("settles O/U with strict greater-than", () => {
    expect(settleValueBoardRow("ou-over-1.5", 2, 0)?.hit).toBe(true);
    expect(settleValueBoardRow("ou-under-2.5", 1, 1)?.hit).toBe(true);
    expect(settleValueBoardRow("ou-over-2.5", 1, 1)?.hit).toBe(false);
  });

  it("settles double chance", () => {
    expect(settleValueBoardRow("dc-1x", 1, 1)?.hit).toBe(true);
    expect(settleValueBoardRow("dc-12", 2, 1)?.hit).toBe(true);
    expect(settleValueBoardRow("dc-x2", 0, 1)?.hit).toBe(true);
    expect(settleValueBoardRow("dc-1x", 0, 2)?.hit).toBe(false);
  });

  it("returns null for unsupported shots markets", () => {
    expect(settleValueBoardRow("shots-over-22.5", 1, 1)).toBeNull();
  });
});

describe("positionPnl / potentialReturn", () => {
  it("computes win and loss", () => {
    expect(positionPnl(true, 100, 2)).toBe(100);
    expect(positionPnl(false, 100, 2)).toBe(-100);
  });

  it("computes potential return as stake * odds", () => {
    expect(potentialReturn(100, 1.85)).toBeCloseTo(185);
  });
});
