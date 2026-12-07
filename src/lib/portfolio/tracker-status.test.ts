import { describe, expect, it } from "vitest";
import {
  liveDecidedFromScore,
  resolveTrackerStatus,
  trackerStatusLabel,
} from "@/lib/portfolio/tracker-status";

describe("liveDecidedFromScore", () => {
  it("locks BTTS yes once both sides score", () => {
    expect(liveDecidedFromScore("btts-yes", 1, 0)).toBe("ongoing");
    expect(liveDecidedFromScore("btts-yes", 1, 1)).toBe("hit");
    expect(liveDecidedFromScore("btts-no", 1, 1)).toBe("miss");
    expect(liveDecidedFromScore("btts-no", 2, 0)).toBe("ongoing");
  });

  it("locks overs early and unders only when breached", () => {
    expect(liveDecidedFromScore("ou-over-2.5", 1, 1)).toBe("ongoing");
    expect(liveDecidedFromScore("ou-over-2.5", 2, 1)).toBe("hit");
    expect(liveDecidedFromScore("ou-under-2.5", 1, 1)).toBe("ongoing");
    expect(liveDecidedFromScore("ou-under-2.5", 2, 1)).toBe("miss");
  });

  it("keeps 1X2 ongoing until full time", () => {
    expect(liveDecidedFromScore("1x2-home", 3, 0)).toBe("ongoing");
  });
});

describe("resolveTrackerStatus", () => {
  it("returns pending before kickoff", () => {
    expect(
      resolveTrackerStatus({
        phase: "pre",
        rowId: "ou-over-2.5",
        status: "open",
      })
    ).toBe("pending");
  });

  it("uses settled portfolio hit/miss", () => {
    expect(
      resolveTrackerStatus({
        phase: "finished",
        rowId: "1x2-home",
        status: "settled",
        hit: true,
      })
    ).toBe("hit");
    expect(
      resolveTrackerStatus({
        phase: "finished",
        rowId: "1x2-home",
        status: "settled",
        hit: false,
      })
    ).toBe("miss");
  });

  it("settles finished open positions from the score", () => {
    expect(
      resolveTrackerStatus({
        phase: "finished",
        rowId: "btts-yes",
        status: "open",
        homeScore: 2,
        awayScore: 1,
      })
    ).toBe("hit");
  });

  it("returns void for voided positions", () => {
    expect(
      resolveTrackerStatus({
        phase: "live",
        rowId: "1x2-draw",
        status: "void",
      })
    ).toBe("void");
  });

  it("labels statuses for UI", () => {
    expect(trackerStatusLabel("ongoing")).toBe("Ongoing");
    expect(trackerStatusLabel("miss")).toBe("Miss");
  });
});
