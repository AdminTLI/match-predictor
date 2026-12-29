import { afterEach, describe, expect, it } from "vitest";
import { absoluteUrl, getSiteUrl } from "@/lib/marketing/site";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

describe("getSiteUrl", () => {
  it("rewrites an apex NEXT_PUBLIC_SITE_URL to the live www host", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://beyondxg.com";
    expect(getSiteUrl()).toBe("https://www.beyondxg.com");
    expect(absoluteUrl("/leagues")).toBe("https://www.beyondxg.com/leagues");
    expect(absoluteUrl("/")).toBe("https://www.beyondxg.com");
  });
});
