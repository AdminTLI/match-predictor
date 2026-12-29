import { describe, expect, it } from "vitest";
import { subscriptionGrantsAccess } from "@/lib/billing/entitlements-pure";

const now = new Date("2026-12-29T12:00:00.000Z");

describe("payment grace", () => {
  it("keeps access for 72 hours after a failed renewal", () => {
    const result = subscriptionGrantsAccess({
      status: "past_due",
      accessRevokedAt: null,
      pastDueSince: "2026-12-27T13:00:00.000Z",
      now,
      graceHours: 72,
    });
    expect(result.grantsAccess).toBe(true);
    expect(result.graceActive).toBe(true);
    expect(result.needsPayment).toBe(false);
  });

  it("requires payment after the grace window, including unpaid subscriptions", () => {
    const pastDue = subscriptionGrantsAccess({
      status: "past_due",
      accessRevokedAt: null,
      pastDueSince: "2026-12-26T11:00:00.000Z",
      now,
      graceHours: 72,
    });
    const unpaid = subscriptionGrantsAccess({
      status: "unpaid",
      accessRevokedAt: null,
      pastDueSince: "2026-12-26T11:00:00.000Z",
      now,
      graceHours: 72,
    });
    expect(pastDue.needsPayment).toBe(true);
    expect(pastDue.grantsAccess).toBe(false);
    expect(unpaid.needsPayment).toBe(true);
    expect(unpaid.grantsAccess).toBe(false);
  });

  it("cuts access when a refund or lost dispute revoked it", () => {
    const result = subscriptionGrantsAccess({
      status: "active",
      accessRevokedAt: "2026-12-29T10:00:00.000Z",
      pastDueSince: null,
      now,
      graceHours: 72,
    });
    expect(result.grantsAccess).toBe(false);
  });
});
