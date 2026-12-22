import { describe, expect, it } from "vitest";
import {
  BETA_PRIVACY_NOTICE_VERSION,
  isBetaHoneypotTriggered,
  parseBetaApplication,
} from "./beta";

const validBase = {
  email: "Ada@Example.com",
  ageConfirmed: true,
  researchAck: true,
  privacyAck: true,
  termsAck: true,
};

describe("parseBetaApplication", () => {
  it("accepts the required beta fields and normalises email", () => {
    const parsed = parseBetaApplication(validBase);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.email).toBe("ada@example.com");
    expect(parsed.data.marketingOptIn).toBe(false);
    expect(parsed.data.privacyNoticeVersion).toBe(BETA_PRIVACY_NOTICE_VERSION);
    expect(parsed.data.preferredName).toBeNull();
  });

  it("rejects missing eligibility and privacy acknowledgements", () => {
    expect(parseBetaApplication({ ...validBase, ageConfirmed: false }).ok).toBe(false);
    expect(parseBetaApplication({ ...validBase, researchAck: false }).ok).toBe(false);
    expect(parseBetaApplication({ ...validBase, privacyAck: false }).ok).toBe(false);
    expect(parseBetaApplication({ ...validBase, termsAck: false }).ok).toBe(false);
    expect(parseBetaApplication({ ...validBase, email: "not-an-email" }).ok).toBe(false);
  });

  it("keeps optional segmentation fields and drops unknown values", () => {
    const parsed = parseBetaApplication({
      ...validBase,
      preferredName: "  Ada  ",
      primaryPlatform: "desktop",
      country: "Netherlands",
      role: "analyst_or_modeler",
      xgExperience: "advanced",
      weeklyResearchTime: "3_to_7h",
      currentTools: ["fbref", "spreadsheets", "not-a-tool"],
      marketsOfInterest: ["1x2", "btts"],
      leaguesOfInterest: ["Eredivisie", "Made Up League"],
      willingnessToPay: "10_to_20",
      preferredBilling: "annual",
      feedbackWillingness: "email_surveys",
      heardFrom: "community",
      marketingOptIn: true,
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.preferredName).toBe("Ada");
    expect(parsed.data.currentTools).toEqual(["fbref", "spreadsheets"]);
    expect(parsed.data.leaguesOfInterest).toEqual(["Eredivisie"]);
    expect(parsed.data.marketingOptIn).toBe(true);
    expect(parsed.data.willingnessToPay).toBe("10_to_20");
  });
});

describe("isBetaHoneypotTriggered", () => {
  it("flags filled honeypot values", () => {
    expect(isBetaHoneypotTriggered({ companyWebsite: "https://spam.test" })).toBe(true);
    expect(isBetaHoneypotTriggered({ companyWebsite: "" })).toBe(false);
    expect(isBetaHoneypotTriggered({})).toBe(false);
  });
});
