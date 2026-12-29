import { describe, expect, it } from "vitest";
import { BRAND_SITE_ORIGIN, canonicalizePublicOrigin } from "@/lib/brand";

describe("canonicalizePublicOrigin", () => {
  it("maps the apex host onto the live www origin", () => {
    expect(BRAND_SITE_ORIGIN).toBe("https://www.beyondxg.com");
    expect(canonicalizePublicOrigin("https://beyondxg.com")).toBe("https://www.beyondxg.com");
    expect(canonicalizePublicOrigin("https://beyondxg.com/")).toBe("https://www.beyondxg.com");
    expect(canonicalizePublicOrigin("https://www.beyondxg.com")).toBe("https://www.beyondxg.com");
    expect(canonicalizePublicOrigin("http://localhost:3000")).toBe("http://localhost:3000");
  });
});
