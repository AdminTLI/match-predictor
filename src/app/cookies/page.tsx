import type { Metadata } from "next";
import { CookieSettingsButton } from "@/components/analytics/CookieSettingsButton";
import { LegalDocLayout } from "@/components/marketing/LegalDocLayout";
import { LegalDocumentBody } from "@/components/marketing/LegalDocumentBody";
import { BRAND_NAME } from "@/lib/brand";
import { COOKIES_DOCUMENT } from "@/lib/legal/documents";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Cookies - Session and optional analytics",
  description: `${BRAND_NAME} uses a necessary session cookie, local theme storage, and optional Google Analytics cookies after consent.`,
  path: "/cookies",
});

export const revalidate = 86400;

export default function CookiesPage() {
  return (
    <LegalDocLayout
      title={COOKIES_DOCUMENT.title}
      updatedLabel={COOKIES_DOCUMENT.updatedLabel}
      downloadHref="/legal/download/cookies"
      downloadName={COOKIES_DOCUMENT.downloadName}
    >
      <LegalDocumentBody doc={COOKIES_DOCUMENT} />
      <div className="no-print">
        <CookieSettingsButton />
      </div>
    </LegalDocLayout>
  );
}
