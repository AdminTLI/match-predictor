import { describe, expect, it } from "vitest";
import { parseLiveClock } from "./clock";

describe("parseLiveClock", () => {
  it("shows HT with no minute even when SportMonks left 45 plus added time", () => {
    const clock = parseLiveClock({
      stateId: 3,
      status: "HT",
      payload: {
        periods: [{ ticking: false, minutes: 45, time_added: 6 }],
      },
    });
    expect(clock).toMatchObject({ phase: "ht", label: "HT", elapsedMinute: 45 });
  });

  it("does not add announced time_added onto a 45th-minute clock", () => {
    const clock = parseLiveClock({
      stateId: 2,
      status: "1st Half",
      payload: {
        periods: [{ ticking: true, minutes: 45, time_added: 4 }],
      },
    });
    expect(clock.label).toBe("45'");
  });

  it("formats first-half stoppage as 45'+n", () => {
    const clock = parseLiveClock({
      stateId: 2,
      status: "1st Half",
      payload: {
        periods: [{ ticking: true, minutes: 51, time_added: 6 }],
      },
    });
    expect(clock.label).toBe("45'+6");
    expect(clock.elapsedMinute).toBe(51);
  });

  it("formats second-half stoppage as 90'+n", () => {
    const clock = parseLiveClock({
      stateId: 22,
      status: "2nd Half",
      payload: {
        periods: [{ ticking: true, minutes: 93 }],
      },
    });
    expect(clock.label).toBe("90'+3");
  });

  it("treats second-half period minutes at or under 45 as relative to 45", () => {
    const clock = parseLiveClock({
      stateId: 22,
      status: "2nd Half",
      payload: {
        periods: [{ ticking: true, minutes: 22 }],
      },
    });
    expect(clock.label).toBe("67'");
    expect(clock.elapsedMinute).toBe(67);
  });

  it("uses fallbackMinute when periods are missing", () => {
    expect(
      parseLiveClock({
        status: "HT",
        fallbackMinute: 51,
      }).label
    ).toBe("HT");
    expect(
      parseLiveClock({
        status: "1st Half",
        fallbackMinute: 47,
      }).label
    ).toBe("45'+2");
  });

  it("does not treat SportMonks Pending as a penalty shootout", () => {
    const clock = parseLiveClock({
      stateId: 26,
      status: "PEN",
      payload: {
        periods: [
          { ticking: false, minutes: 48 },
          { ticking: true, minutes: 51 },
        ],
      },
    });
    expect(clock.label).not.toBe("PEN");
    expect(clock.label).toBe("51'");
  });

  it("treats current SportMonks 2nd-half state 22 as a clock, not penalties", () => {
    const clock = parseLiveClock({
      stateId: 22,
      status: "PEN",
      payload: { periods: [{ ticking: true, minutes: 51 }] },
    });
    expect(clock.label).toBe("51'");
  });

  it.each(["Not Started", "Postponed", "Suspended", "Interrupted", "Awaiting Updates"])(
    "shows the full %s status without cutting it off",
    (status) => {
      expect(parseLiveClock({ status }).label).toBe(status);
    }
  );

  it("expands the NS short code and falls back to LIVE with no status", () => {
    expect(parseLiveClock({ stateId: 1, status: "NS" }).label).toBe("Not Started");
    expect(parseLiveClock({ status: null }).label).toBe("LIVE");
  });

  it("does not prefix 1H or 2H on the pill", () => {
    const first = parseLiveClock({
      stateId: 2,
      status: "1st Half",
      payload: { periods: [{ ticking: true, minutes: 32 }] },
    });
    const second = parseLiveClock({
      stateId: 22,
      status: "2nd Half",
      payload: { periods: [{ ticking: true, minutes: 67 }] },
    });
    expect(first.label).toBe("32'");
    expect(second.label).toBe("67'");
  });
});
