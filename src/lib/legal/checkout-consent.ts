export type CheckoutConsentInput = {
  acceptTerms?: unknown;
  withdrawalWaiver?: unknown;
};

export type CheckoutConsentResult =
  | { ok: true }
  | { ok: false; error: string };

export function parseCheckoutConsent(body: CheckoutConsentInput): CheckoutConsentResult {
  if (body.acceptTerms !== true) {
    return { ok: false, error: "Please agree to the current Terms of Use before checkout." };
  }
  if (body.withdrawalWaiver !== true) {
    return {
      ok: false,
      error:
        "Please request immediate digital access and acknowledge that the 14-day withdrawal right ends once access begins.",
    };
  }
  return { ok: true };
}
