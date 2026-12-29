import { describe, expect, it } from "vitest";
import { unpaidProductApiDenial } from "./unpaid-gate";

describe("unpaidProductApiDenial", () => {
  it("returns 402 when a plan must be selected", () => {
    expect(
      unpaidProductApiDenial({
        needsPlanSelection: true,
        needsPayment: false,
        effectiveTier: "free",
      })
    ).toEqual({
      status: 402,
      error: "Choose a plan to continue.",
      code: "needs_plan_selection",
    });
  });

  it("allows accepted users who still have access", () => {
    expect(
      unpaidProductApiDenial({
        needsPlanSelection: false,
        needsPayment: false,
        effectiveTier: "pulse",
      })
    ).toBeNull();
  });
});
