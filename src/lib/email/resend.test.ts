import { describe, expect, it } from "vitest";
import { displayName, formatEurAmount } from "@/lib/email/resend";

describe("email helpers", () => {
  it("falls back when a display name is missing", () => {
    expect(displayName("")).toBe("there");
    expect(displayName("  Ada  ")).toBe("Ada");
  });

  it("formats euro amounts from Stripe cents", () => {
    expect(formatEurAmount(100, "eur")).toMatch(/1/);
    expect(formatEurAmount(2999, "eur")).toMatch(/29/);
  });
});
