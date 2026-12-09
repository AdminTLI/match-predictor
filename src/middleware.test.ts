import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { isPublicPath, middleware, normalizePathname } from "./middleware";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

function makeRequest(path: string, opts?: { cookie?: string; auth?: string }) {
  const headers = new Headers();
  if (opts?.cookie) headers.set("cookie", opts.cookie);
  if (opts?.auth) headers.set("authorization", opts.auth);
  return new NextRequest(new URL(`https://example.test${path}`), { headers });
}

describe("middleware path helpers", () => {
  it("normalizes trailing slashes", () => {
    expect(normalizePathname("/")).toBe("/");
    expect(normalizePathname("/home/")).toBe("/home");
  });

  it("keeps marketing public and product private", () => {
    expect(isPublicPath("/")).toBe(true);
    expect(isPublicPath("/pricing")).toBe(true);
    expect(isPublicPath("/guides/foo")).toBe(true);
    expect(isPublicPath("/opengraph-image")).toBe(true);
    expect(isPublicPath("/twitter-image")).toBe(true);
    expect(isPublicPath("/icon")).toBe(true);
    expect(isPublicPath("/apple-icon")).toBe(true);
    expect(isPublicPath("/manifest.webmanifest")).toBe(true);
    expect(isPublicPath("/.well-known/security.txt")).toBe(true);
    expect(isPublicPath("/api/glpm/live-scores")).toBe(true);
    expect(isPublicPath("/api/waitlist")).toBe(true);
    expect(isPublicPath("/home")).toBe(false);
    expect(isPublicPath("/api/glpm/predict")).toBe(false);
  });
});

describe("middleware fail-closed", () => {
  it("denies product pages when AUTH_SECRET is missing", async () => {
    delete process.env.AUTH_SECRET;
    const res = await middleware(makeRequest("/home"));
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    expect(res.headers.get("location")).toContain("/login");
  });

  it("returns 503 for protected APIs when AUTH_SECRET is missing", async () => {
    delete process.env.AUTH_SECRET;
    const res = await middleware(makeRequest("/api/glpm/predict"));
    expect(res.status).toBe(503);
  });

  it("still allows public marketing without AUTH_SECRET", async () => {
    delete process.env.AUTH_SECRET;
    const res = await middleware(makeRequest("/pricing"));
    expect(res.status).toBe(200);
  });
});
