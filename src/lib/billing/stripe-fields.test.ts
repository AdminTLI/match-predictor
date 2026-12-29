import { describe, expect, it } from "vitest";
import type Stripe from "stripe";
import {
  subscriptionIdFromInvoice,
  subscriptionPeriodEnd,
} from "@/lib/billing/stripe-fields";

describe("stripe field paths", () => {
  it("reads the renewal date from the subscription item", () => {
    const sub = {
      items: { data: [{ current_period_end: 1_800_000_000 }] },
    } as unknown as Stripe.Subscription;
    expect(subscriptionPeriodEnd(sub)).toBe(1_800_000_000);
  });

  it("reads the subscription id from invoice.parent.subscription_details", () => {
    const invoice = {
      parent: { subscription_details: { subscription: "sub_123" } },
    } as unknown as Stripe.Invoice;
    expect(subscriptionIdFromInvoice(invoice)).toBe("sub_123");
  });
});
