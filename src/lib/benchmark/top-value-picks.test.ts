import { describe, expect, it } from "vitest";
import { isOraclePlanAccess } from "@/lib/benchmark/top-value-picks";

describe("isOraclePlanAccess", () => {
  it("unlocks oracle plan and admins", () => {
    expect(isOraclePlanAccess({ plan: "oracle", role: "user" })).toBe(true);
    expect(isOraclePlanAccess({ plan: "Oracle", role: "user" })).toBe(true);
    expect(isOraclePlanAccess({ plan: "edge", role: "admin" })).toBe(true);
  });

  it("locks pulse/edge/null for normal users", () => {
    expect(isOraclePlanAccess({ plan: "edge", role: "user" })).toBe(false);
    expect(isOraclePlanAccess({ plan: "pulse", role: "user" })).toBe(false);
    expect(isOraclePlanAccess({ plan: null, role: "user" })).toBe(false);
  });
});
