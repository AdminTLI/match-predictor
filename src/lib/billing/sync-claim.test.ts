import { describe, expect, it } from "vitest";
import { claimWebhookEvent } from "@/lib/billing/sync";

function claimClient(existing: { status: string; claimed_at: string } | null) {
  let inserted = false;
  return {
    from() {
      return {
        async insert() {
          if (!inserted && !existing) {
            inserted = true;
            return { error: null };
          }
          return { error: { code: "23505", message: "duplicate" } };
        },
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  return { data: existing };
                },
              };
            },
          };
        },
        update() {
          return {
            eq() {
              return {
                async neq() {
                  return { error: null };
                },
              };
            },
          };
        },
      };
    },
  };
}

describe("webhook claim", () => {
  it("treats a finished event as a duplicate", async () => {
    const client = claimClient({
      status: "done",
      claimed_at: new Date().toISOString(),
    }) as never;
    await expect(claimWebhookEvent(client, "evt_1", "invoice.paid")).resolves.toBe("duplicate");
  });

  it("rejects a fresh in-progress claim so Stripe can retry later", async () => {
    const client = claimClient({
      status: "processing",
      claimed_at: new Date().toISOString(),
    }) as never;
    await expect(claimWebhookEvent(client, "evt_2", "invoice.paid")).rejects.toThrow(
      /already processing/
    );
  });

  it("reclaims a stale processing event", async () => {
    const client = claimClient({
      status: "processing",
      claimed_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    }) as never;
    await expect(claimWebhookEvent(client, "evt_3", "invoice.paid")).resolves.toBe("claimed");
  });
});
