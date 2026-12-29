import { describe, expect, it } from "vitest";
import { isCancelReason } from "@/lib/billing/cancel";

describe("cancel reasons", () => {
  it("accepts the recorded reasons and rejects unknown text", () => {
    expect(isCancelReason("too_expensive")).toBe(true);
    expect(isCancelReason("not_using")).toBe(true);
    expect(isCancelReason("missing_feature")).toBe(true);
    expect(isCancelReason("switching")).toBe(true);
    expect(isCancelReason("other")).toBe(true);
    expect(isCancelReason("because")).toBe(false);
  });
});
