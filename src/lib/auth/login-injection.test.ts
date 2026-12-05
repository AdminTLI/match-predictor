import { describe, expect, it } from "vitest";

/**
 * Live probes against production login. These assert injection / type-confusion
 * payloads never mint a session cookie and never leak SQL/DB errors.
 *
 * Skip automatically when RUN_LIVE_AUTH_PROBES is not set so CI stays offline-safe.
 */
const BASE = process.env.LIVE_APP_URL?.replace(/\/$/, "") || "https://dynamixg.vercel.app";
const runLive = process.env.RUN_LIVE_AUTH_PROBES === "1";

const PAYLOADS: Array<{ username: unknown; password: unknown; label: string }> = [
  { label: "classic or-1=1", username: "' OR 1=1--", password: "' OR 1=1--" },
  { label: "double-quote or", username: '" OR ""="', password: '" OR ""="' },
  { label: "admin comment", username: "admin'--", password: "x" },
  { label: "union select", username: "x' UNION SELECT 1--", password: "x" },
  { label: "null byte", username: "admin\u0000", password: "pass\u0000" },
  { label: "oversized", username: "a".repeat(8000), password: "b".repeat(8000) },
  { label: "array username", username: ["admin"], password: "x" },
  { label: "object username", username: { a: 1 }, password: "x" },
  { label: "empty", username: "", password: "" },
];

describe.runIf(runLive)("live login injection probes", () => {
  for (const payload of PAYLOADS) {
    it(`rejects ${payload.label}`, async () => {
      const res = await fetch(`${BASE}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          username: payload.username,
          password: payload.password,
        }),
      });
      const setCookie = res.headers.get("set-cookie") ?? "";
      const text = await res.text();
      expect([400, 401, 403, 503]).toContain(res.status);
      expect(setCookie.toLowerCase()).not.toMatch(/session|auth|token/);
      expect(text.toLowerCase()).not.toMatch(/syntax error|pg_|sqlstate|postgres|relation /);
      // Successful auth would be 200 with ok:true
      expect(res.status).not.toBe(200);
    });
  }
});

describe("login injection suite is registered", () => {
  it("defines payloads for offline CI visibility", () => {
    expect(PAYLOADS.length).toBeGreaterThan(5);
  });
});
