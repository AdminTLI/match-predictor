import { afterEach, describe, expect, it } from "vitest";
import { allowDurableRateLimit } from "./durable-rate-limit";
import { resetRateLimitBucketsForTests } from "./rate-limit";

describe("allowDurableRateLimit", () => {
  afterEach(() => {
    resetRateLimitBucketsForTests();
  });

  it("returns 429-style denial after the window quota", async () => {
    const key = `test:${Date.now()}`;
    expect((await allowDurableRateLimit(key, { limit: 2, windowMs: 60_000 })).allowed).toBe(
      true
    );
    expect((await allowDurableRateLimit(key, { limit: 2, windowMs: 60_000 })).allowed).toBe(
      true
    );
    const denied = await allowDurableRateLimit(key, { limit: 2, windowMs: 60_000 });
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSec).toBeGreaterThan(0);
  });
});
