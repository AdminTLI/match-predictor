import { describe, expect, it } from "vitest";
import { discountAlreadyUsed } from "@/lib/billing/discounts";

function fakeClient(rows: Array<Record<string, string | null>>) {
  return {
    from() {
      const filters: Record<string, string> = {};
      const chain = {
        select() {
          return chain;
        },
        eq(column: string, value: string) {
          filters[column] = value;
          return chain;
        },
        limit() {
          return chain;
        },
        async maybeSingle() {
          const match = rows.find((row) =>
            Object.entries(filters).every(([key, value]) => row[key] === value)
          );
          return { data: match ? { id: "row" } : null };
        },
      };
      return chain;
    },
  };
}

describe("discount reuse", () => {
  it("withholds the offer when the account, email, or card fingerprint already used it", async () => {
    const client = fakeClient([
      {
        kind: "post_trial_50",
        user_id: "user-1",
        normalized_email: "alex@example.com",
        stripe_payment_method_fingerprint: "fp_123",
      },
    ]) as never;

    expect(
      await discountAlreadyUsed(client, {
        kind: "post_trial_50",
        userId: "user-1",
        email: "other@example.com",
      })
    ).toBe(true);

    expect(
      await discountAlreadyUsed(client, {
        kind: "post_trial_50",
        userId: "user-2",
        email: "Alex@Example.com",
      })
    ).toBe(true);

    expect(
      await discountAlreadyUsed(client, {
        kind: "post_trial_50",
        userId: "user-3",
        email: "new@example.com",
        fingerprint: "fp_123",
      })
    ).toBe(true);

    expect(
      await discountAlreadyUsed(client, {
        kind: "post_trial_50",
        userId: "user-3",
        email: "new@example.com",
        fingerprint: "fp_other",
      })
    ).toBe(false);
  });
});
