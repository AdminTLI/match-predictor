import { describe, expect, it } from "vitest";
import {
  adminWindowRange,
  parseAdminWindow,
  settledAtInAdminWindow,
} from "@/lib/admin/windows";

describe("parseAdminWindow", () => {
  it("parses known windows and defaults", () => {
    expect(parseAdminWindow("7d")).toBe("7d");
    expect(parseAdminWindow("season")).toBe("season");
    expect(parseAdminWindow("nope")).toBe("30d");
  });
});

describe("adminWindowRange", () => {
  it("returns null from for all", () => {
    const range = adminWindowRange("all", new Date("2026-12-09T12:00:00Z"));
    expect(range.fromIso).toBeNull();
    expect(range.toIso).toBe("2026-12-09T12:00:00.000Z");
  });

  it("uses ~30d lookback for 30d", () => {
    const range = adminWindowRange("30d", new Date("2026-12-09T12:00:00Z"));
    expect(range.fromIso).toBe("2026-11-09T12:00:00.000Z");
  });
});

describe("settledAtInAdminWindow", () => {
  it("includes when from is null", () => {
    expect(
      settledAtInAdminWindow(
        "2020-01-01T00:00:00.000Z",
        null,
        "2026-12-09T00:00:00.000Z"
      )
    ).toBe(true);
  });

  it("excludes before from", () => {
    expect(
      settledAtInAdminWindow(
        "2026-11-01T00:00:00.000Z",
        "2026-12-01T00:00:00.000Z",
        "2026-12-09T00:00:00.000Z"
      )
    ).toBe(false);
  });
});
