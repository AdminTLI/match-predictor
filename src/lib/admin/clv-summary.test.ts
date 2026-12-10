import { describe, expect, it } from "vitest";
import { computeClv } from "@/lib/admin/clv-summary";

describe("computeClv", () => {
  it("is positive when closing odds are longer than taken", () => {
    expect(computeClv(2.0, 2.2)).toBeCloseTo(0.1, 6);
  });

  it("is negative when closing shortens", () => {
    expect(computeClv(2.2, 2.0)).toBeCloseTo(2 / 2.2 - 1, 6);
  });

  it("returns null for invalid odds", () => {
    expect(computeClv(1, 2)).toBeNull();
    expect(computeClv(2, 1)).toBeNull();
  });
});
