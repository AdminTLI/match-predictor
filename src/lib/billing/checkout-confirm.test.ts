import { describe, expect, it } from "vitest";
import {
  checkoutSessionBelongsToUser,
  checkoutSessionIdLooksValid,
} from "@/lib/billing/sync";

describe("checkout confirm guards", () => {
  it("accepts Stripe checkout session ids", () => {
    expect(checkoutSessionIdLooksValid("cs_test_abc123")).toBe(true);
    expect(checkoutSessionIdLooksValid("cs_live_abc123")).toBe(true);
    expect(checkoutSessionIdLooksValid("sub_123")).toBe(false);
  });

  it("requires the signed-in user and matching customer", () => {
    const session = {
      client_reference_id: "user-1",
      metadata: { userId: "user-1" },
      customer: "cus_123",
    };
    expect(
      checkoutSessionBelongsToUser(session, {
        userId: "user-1",
        stripeCustomerId: "cus_123",
      })
    ).toBe(true);
    expect(
      checkoutSessionBelongsToUser(session, {
        userId: "user-2",
        stripeCustomerId: "cus_123",
      })
    ).toBe(false);
    expect(
      checkoutSessionBelongsToUser(session, {
        userId: "user-1",
        stripeCustomerId: "cus_other",
      })
    ).toBe(false);
  });
});
