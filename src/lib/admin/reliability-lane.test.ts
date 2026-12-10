import { describe, expect, it } from "vitest";
import {
  parseAdminReliabilityMin,
  passesAdminLane,
} from "@/lib/admin/reliability-lane";

describe("parseAdminReliabilityMin", () => {
  it("accepts 60 and 70", () => {
    expect(parseAdminReliabilityMin("60")).toBe(60);
    expect(parseAdminReliabilityMin("70")).toBe(70);
  });

  it("defaults invalid values to 60", () => {
    expect(parseAdminReliabilityMin("80")).toBe(60);
    expect(parseAdminReliabilityMin(null)).toBe(60);
  });
});

describe("passesAdminLane", () => {
  it("requires OVR >= 70 for both lanes", () => {
    expect(
      passesAdminLane({ ovr_score: 69.9, reliability_score: 80 }, 60)
    ).toBe(false);
    expect(
      passesAdminLane({ ovr_score: 70, reliability_score: 60 }, 60)
    ).toBe(true);
  });

  it("filters Rel >= 70 lane tighter than Rel >= 60", () => {
    const row = { ovr_score: 75, reliability_score: 65 };
    expect(passesAdminLane(row, 60)).toBe(true);
    expect(passesAdminLane(row, 70)).toBe(false);
    expect(
      passesAdminLane({ ovr_score: 75, reliability_score: 70 }, 70)
    ).toBe(true);
  });
});
