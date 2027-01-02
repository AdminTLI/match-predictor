import { describe, expect, it } from "vitest";
import {
  GOOGLE_TAG_ID,
  buildGoogleTagInitScript,
  isGoogleAnalyticsCookie,
  parseAnalyticsConsent,
} from "./google-tag";

describe("google tag", () => {
  it("uses the Analytics Google tag ID", () => {
    expect(GOOGLE_TAG_ID).toBe("GTM-5WZZ6VCN");
  });

  it("parses stored consent values", () => {
    expect(parseAnalyticsConsent("granted")).toBe("granted");
    expect(parseAnalyticsConsent("denied")).toBe("denied");
    expect(parseAnalyticsConsent("yes")).toBeNull();
    expect(parseAnalyticsConsent(null)).toBeNull();
  });

  it("defaults Consent Mode to denied and configs the Google tag", () => {
    const script = buildGoogleTagInitScript("GTM-5WZZ6VCN");
    expect(script).toContain("analytics_storage: 'denied'");
    expect(script).toContain("ad_storage: 'denied'");
    expect(script).toContain("gtag('config', \"GTM-5WZZ6VCN\")");
    expect(script).toContain("beyondxg-analytics-consent");
  });

  it("recognises Google Analytics cookies", () => {
    expect(isGoogleAnalyticsCookie("_ga")).toBe(true);
    expect(isGoogleAnalyticsCookie("_ga_ABC123")).toBe(true);
    expect(isGoogleAnalyticsCookie("mp_session")).toBe(false);
  });
});
