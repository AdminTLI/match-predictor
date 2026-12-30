/** Bump a version when that document changes in a material way. */
export const TERMS_VERSION = "2026-12-29";
export const PRIVACY_VERSION = "2026-12-29";
export const DISCLAIMER_VERSION = "2026-12-23";
export const COOKIES_VERSION = "2026-12-23";

export const LEGAL_DOCUMENT_VERSIONS = {
  terms: TERMS_VERSION,
  privacy: PRIVACY_VERSION,
  disclaimer: DISCLAIMER_VERSION,
  cookies: COOKIES_VERSION,
} as const;

export type LegalDocumentSlug = keyof typeof LEGAL_DOCUMENT_VERSIONS;

export function currentLegalVersions() {
  return {
    termsVersion: TERMS_VERSION,
    privacyVersion: PRIVACY_VERSION,
    disclaimerVersion: DISCLAIMER_VERSION,
    cookiesVersion: COOKIES_VERSION,
  };
}

/** How long one Terms acceptance lasts before we ask again, even if the version changes meanwhile. */
export const TERMS_ACCEPTANCE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export type TermsAcceptance = {
  version: string;
  /** Unix seconds. */
  acceptedAt: number;
};

export function isTermsAcceptanceFresh(
  acceptedAt: number | null | undefined,
  nowSeconds = Math.floor(Date.now() / 1000)
): boolean {
  return (
    typeof acceptedAt === "number" &&
    Number.isFinite(acceptedAt) &&
    nowSeconds - acceptedAt < TERMS_ACCEPTANCE_MAX_AGE_SECONDS
  );
}

export function sessionHasValidTerms(session: {
  tv?: string | null;
  ta?: number | null;
}): boolean {
  if (typeof session.ta === "number") {
    return isTermsAcceptanceFresh(session.ta);
  }
  // Sessions issued before `ta` existed only carry a version. They expire within 7 days.
  return session.tv === TERMS_VERSION;
}
