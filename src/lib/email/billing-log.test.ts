import { describe, expect, it } from "vitest";
import { claimBillingEmail } from "@/lib/email/billing-log";

describe("billing email dedupe", () => {
  it("returns duplicate when the idempotency key already exists", async () => {
    const client = {
      from() {
        return {
          async insert() {
            return { error: { code: "23505", message: "duplicate" } };
          },
        };
      },
    } as never;
    await expect(
      claimBillingEmail(client, {
        key: "trial-ending/user/3/2026-12-29",
        userId: "user",
        template: "trial-ending",
      })
    ).resolves.toBe("duplicate");
  });
});
