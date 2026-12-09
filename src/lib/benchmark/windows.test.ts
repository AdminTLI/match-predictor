import { describe, expect, it } from "vitest";
import {
  benchmarkWindowRange,
  parseBenchmarkWindow,
  settledAtInWindow,
} from "@/lib/benchmark/windows";

describe("benchmark windows", () => {
  it("defaults unknown window to 1w", () => {
    expect(parseBenchmarkWindow(null)).toBe("1w");
    expect(parseBenchmarkWindow("nope")).toBe("1w");
    expect(parseBenchmarkWindow("1m")).toBe("1m");
  });

  it("computes 1d and 1w from bounds", () => {
    const now = new Date("2026-06-15T12:00:00.000Z");
    const day = benchmarkWindowRange("1d", now);
    expect(day.toIso).toBe("2026-06-15T12:00:00.000Z");
    expect(day.fromIso).toBe("2026-06-14T12:00:00.000Z");

    const week = benchmarkWindowRange("1w", now);
    expect(week.fromIso).toBe("2026-06-08T12:00:00.000Z");
  });

  it("settledAtInWindow is inclusive on both ends", () => {
    expect(
      settledAtInWindow(
        "2026-06-14T12:00:00.000Z",
        "2026-06-14T12:00:00.000Z",
        "2026-06-15T12:00:00.000Z"
      )
    ).toBe(true);
    expect(
      settledAtInWindow(
        "2026-06-15T12:00:00.000Z",
        "2026-06-14T12:00:00.000Z",
        "2026-06-15T12:00:00.000Z"
      )
    ).toBe(true);
    expect(
      settledAtInWindow(
        "2026-06-14T11:59:59.000Z",
        "2026-06-14T12:00:00.000Z",
        "2026-06-15T12:00:00.000Z"
      )
    ).toBe(false);
    expect(settledAtInWindow(null, "a", "z")).toBe(false);
  });
});
