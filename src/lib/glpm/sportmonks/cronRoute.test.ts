import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { isGlpmCronAuthorized } from "./cronRoute";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

function req(opts?: { auth?: string; secret?: string }) {
  const url = new URL("https://example.test/api/cron/test?run=true");
  if (opts?.secret) url.searchParams.set("secret", opts.secret);
  const headers = new Headers();
  if (opts?.auth) headers.set("authorization", opts.auth);
  return new NextRequest(url, { headers });
}

describe("isGlpmCronAuthorized", () => {
  it("fails closed when no cron secret is configured", () => {
    delete process.env.SYNC_CRON_SECRET;
    delete process.env.CRON_SECRET;
    expect(isGlpmCronAuthorized(req({ auth: "Bearer anything" }))).toBe(false);
    expect(isGlpmCronAuthorized(req())).toBe(false);
  });

  it("accepts matching Bearer SYNC_CRON_SECRET", () => {
    process.env.SYNC_CRON_SECRET = "sync-secret";
    delete process.env.CRON_SECRET;
    expect(isGlpmCronAuthorized(req({ auth: "Bearer sync-secret" }))).toBe(true);
    expect(isGlpmCronAuthorized(req({ auth: "Bearer wrong" }))).toBe(false);
  });

  it("falls back to CRON_SECRET", () => {
    delete process.env.SYNC_CRON_SECRET;
    process.env.CRON_SECRET = "cron-secret";
    expect(isGlpmCronAuthorized(req({ auth: "Bearer cron-secret" }))).toBe(true);
  });

  it("rejects query-string secrets (Bearer only)", () => {
    process.env.SYNC_CRON_SECRET = "sync-secret";
    expect(isGlpmCronAuthorized(req({ secret: "sync-secret" }))).toBe(false);
    expect(isGlpmCronAuthorized(req({ secret: "nope" }))).toBe(false);
  });

  it("rejects missing Authorization and different-length tokens", () => {
    process.env.SYNC_CRON_SECRET = "sync-secret";
    expect(isGlpmCronAuthorized(req())).toBe(false);
    expect(isGlpmCronAuthorized(req({ auth: "Bearer sync-secret-extra" }))).toBe(false);
    expect(isGlpmCronAuthorized(req({ auth: "Basic sync-secret" }))).toBe(false);
  });
});
