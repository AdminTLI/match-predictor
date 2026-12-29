import { afterEach, describe, expect, it } from "vitest";
import { getBillingAbuseSalt, isBetaProductAccessOpen } from "@/lib/billing/config";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

describe("billing launch gate", () => {
  it("keeps beta access open when the launch date is missing or invalid", () => {
    delete process.env.BILLING_LAUNCH_AT;
    expect(isBetaProductAccessOpen(new Date("2026-12-29T00:00:00Z"))).toBe(true);
    process.env.BILLING_LAUNCH_AT = "not-a-date";
    expect(isBetaProductAccessOpen(new Date("2026-12-29T00:00:00Z"))).toBe(true);
  });

  it("opens trials only after the launch instant", () => {
    process.env.BILLING_LAUNCH_AT = "2026-12-29T12:00:00.000Z";
    expect(isBetaProductAccessOpen(new Date("2026-12-29T11:59:59.000Z"))).toBe(true);
    expect(isBetaProductAccessOpen(new Date("2026-12-29T12:00:00.000Z"))).toBe(false);
  });
});

describe("billing abuse salt", () => {
  it("requires a dedicated salt in production", () => {
    delete process.env.BILLING_ABUSE_SALT;
    const previous = process.env.NODE_ENV;
    Object.defineProperty(process.env, "NODE_ENV", { value: "production", configurable: true });
    try {
      expect(() => getBillingAbuseSalt()).toThrow(/BILLING_ABUSE_SALT/);
    } finally {
      Object.defineProperty(process.env, "NODE_ENV", { value: previous, configurable: true });
    }
  });

  it("falls back outside production", () => {
    delete process.env.BILLING_ABUSE_SALT;
    process.env.AUTH_SECRET = "dev-secret";
    expect(getBillingAbuseSalt()).toBe("dev-secret");
  });
});
