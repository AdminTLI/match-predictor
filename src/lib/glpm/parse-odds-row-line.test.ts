import { describe, expect, it } from "vitest";
import { parseLineFromRowId } from "@/lib/glpm/parse-odds-row-line";

describe("parseLineFromRowId", () => {
  it("parses match O/U lines as positive (not negative from the hyphen)", () => {
    expect(parseLineFromRowId("ou-over-0.5")).toBe(0.5);
    expect(parseLineFromRowId("ou-under-0.5")).toBe(0.5);
    expect(parseLineFromRowId("ou-over-1.5")).toBe(1.5);
    expect(parseLineFromRowId("ou-under-1.5")).toBe(1.5);
    expect(parseLineFromRowId("ou-over-2.5")).toBe(2.5);
    expect(parseLineFromRowId("ou-under-3.5")).toBe(3.5);
  });

  it("parses team totals and Asian handicap lines", () => {
    expect(parseLineFromRowId("tt-home-over-1.5")).toBe(1.5);
    expect(parseLineFromRowId("ah-away-0.5")).toBe(0.5);
    expect(parseLineFromRowId("ah-home--0.5")).toBe(-0.5);
    expect(parseLineFromRowId("ah-home--1.5")).toBe(-1.5);
  });

  it("parses European handicap lines including negatives", () => {
    expect(parseLineFromRowId("eh--1-h")).toBe(-1);
    expect(parseLineFromRowId("eh--2-d")).toBe(-2);
    expect(parseLineFromRowId("eh-1-a")).toBe(1);
    expect(parseLineFromRowId("eh-3-h")).toBe(3);
  });

  it("returns null when no line is present", () => {
    expect(parseLineFromRowId("1x2-home")).toBeNull();
    expect(parseLineFromRowId("btts-yes")).toBeNull();
    expect(parseLineFromRowId("dc-1x")).toBeNull();
  });
});
