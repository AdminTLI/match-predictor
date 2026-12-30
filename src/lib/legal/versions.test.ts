import { describe, expect, it } from "vitest";
import {
  COOKIES_VERSION,
  DISCLAIMER_VERSION,
  PRIVACY_VERSION,
  TERMS_ACCEPTANCE_MAX_AGE_SECONDS,
  TERMS_VERSION,
  currentLegalVersions,
  isTermsAcceptanceFresh,
  sessionHasValidTerms,
} from "./versions";

describe("legal versions", () => {
  it("exposes dated document versions", () => {
    expect(TERMS_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(PRIVACY_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(DISCLAIMER_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(COOKIES_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(currentLegalVersions().termsVersion).toBe(TERMS_VERSION);
  });

  it("keeps an acceptance valid for 30 days", () => {
    const now = 1_800_000_000;
    const day = 60 * 60 * 24;
    expect(isTermsAcceptanceFresh(now, now)).toBe(true);
    expect(isTermsAcceptanceFresh(now - 29 * day, now)).toBe(true);
    expect(isTermsAcceptanceFresh(now - 30 * day, now)).toBe(false);
    expect(isTermsAcceptanceFresh(null, now)).toBe(false);
    expect(isTermsAcceptanceFresh(undefined, now)).toBe(false);
  });

  it("does not ask again when only the Terms version changed", () => {
    const now = Math.floor(Date.now() / 1000);
    expect(sessionHasValidTerms({ tv: "2026-01-01", ta: now - 60 })).toBe(true);
    expect(
      sessionHasValidTerms({ tv: TERMS_VERSION, ta: now - TERMS_ACCEPTANCE_MAX_AGE_SECONDS })
    ).toBe(false);
  });

  it("falls back to the version for sessions without an acceptance time", () => {
    expect(sessionHasValidTerms({ tv: TERMS_VERSION })).toBe(true);
    expect(sessionHasValidTerms({ tv: "2026-01-01", ta: null })).toBe(false);
    expect(sessionHasValidTerms({ tv: null, ta: null })).toBe(false);
  });
});
