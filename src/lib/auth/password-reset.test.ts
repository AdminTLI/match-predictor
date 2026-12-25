import { describe, expect, it } from "vitest";
import { hashResetToken, isResetTokenExpired } from "@/lib/auth/password-reset";

describe("password reset helpers", () => {
  it("hashes tokens stably", () => {
    expect(hashResetToken("abc")).toBe(hashResetToken("abc"));
    expect(hashResetToken("abc")).not.toBe(hashResetToken("abd"));
  });

  it("treats missing or past expiry as expired", () => {
    expect(isResetTokenExpired(null)).toBe(true);
    expect(isResetTokenExpired("2020-01-01T00:00:00.000Z")).toBe(true);
    expect(isResetTokenExpired(new Date(Date.now() + 60_000).toISOString())).toBe(false);
  });
});
