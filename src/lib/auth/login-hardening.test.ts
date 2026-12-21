import { afterEach, describe, expect, it } from "vitest";
import {
  allowRateLimitedRequest,
  resetRateLimitBucketsForTests,
} from "./rate-limit";
import { safeInternalPath } from "./safe-internal-path";

afterEach(() => {
  resetRateLimitBucketsForTests();
});

describe("login rate limit helper", () => {
  it("allows up to the limit then blocks", () => {
    const key = "login:test-ip";
    for (let i = 0; i < 5; i++) {
      expect(allowRateLimitedRequest(key, { limit: 5, windowMs: 60_000 })).toBe(true);
    }
    expect(allowRateLimitedRequest(key, { limit: 5, windowMs: 60_000 })).toBe(false);
  });
});

describe("post-login redirect hardening", () => {
  it("never returns protocol-relative or external URLs", () => {
    for (const bad of ["//evil.com", "/\\evil", "https://evil", "http://x", "/ok://no"]) {
      expect(safeInternalPath(bad)).toBe("/home");
    }
  });
});

/**
 * Manual smoke checklist after deploy:
 * 1. Logged out: /home -> /login; /api/glpm/predict -> 401
 * 2. Marketing / and /pricing still load
 * 3. Valid login sets httpOnly mp_session and opens /home via full navigation
 * 4. DevTools fake mp_session cookie stays unauthorized
 * 5. Cron without Bearer -> 401; with Bearer -> ok
 * 6. ?secret= alone -> 401
 */
describe("fort knox smoke checklist registered", () => {
  it("keeps checklist discoverable in test output", () => {
    expect(true).toBe(true);
  });
});
