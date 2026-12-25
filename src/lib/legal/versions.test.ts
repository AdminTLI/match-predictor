import { describe, expect, it } from "vitest";
import {
  COOKIES_VERSION,
  DISCLAIMER_VERSION,
  PRIVACY_VERSION,
  TERMS_VERSION,
  currentLegalVersions,
  sessionHasCurrentTerms,
} from "./versions";

describe("legal versions", () => {
  it("exposes dated document versions", () => {
    expect(TERMS_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(PRIVACY_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(DISCLAIMER_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(COOKIES_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(currentLegalVersions().termsVersion).toBe(TERMS_VERSION);
  });

  it("accepts only the current Terms version", () => {
    expect(sessionHasCurrentTerms(TERMS_VERSION)).toBe(true);
    expect(sessionHasCurrentTerms("2026-01-01")).toBe(false);
    expect(sessionHasCurrentTerms(null)).toBe(false);
    expect(sessionHasCurrentTerms(undefined)).toBe(false);
  });
});
