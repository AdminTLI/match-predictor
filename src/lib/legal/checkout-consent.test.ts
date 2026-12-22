import { describe, expect, it } from "vitest";
import { parseCheckoutConsent } from "./checkout-consent";

describe("parseCheckoutConsent", () => {
  it("requires both Terms acceptance and the withdrawal waiver", () => {
    expect(parseCheckoutConsent({}).ok).toBe(false);
    expect(parseCheckoutConsent({ acceptTerms: true }).ok).toBe(false);
    expect(parseCheckoutConsent({ withdrawalWaiver: true }).ok).toBe(false);
    expect(parseCheckoutConsent({ acceptTerms: true, withdrawalWaiver: true })).toEqual({
      ok: true,
    });
  });
});
