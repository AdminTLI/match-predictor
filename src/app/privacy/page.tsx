import type { Metadata } from "next";
import { LegalDocLayout } from "@/components/marketing/LegalDocLayout";
import { LegalDocumentBody } from "@/components/marketing/LegalDocumentBody";
import { BRAND_NAME } from "@/lib/brand";
import { PRIVACY_DOCUMENT } from "@/lib/legal/documents";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Privacy - Policy",
  description: `How ${BRAND_NAME} handles personal data for beta access, accounts, billing, and product use.`,
  path: "/privacy",
});

export const revalidate = 86400;

export default function PrivacyPage() {
  return (
    <LegalDocLayout
      title={PRIVACY_DOCUMENT.title}
      updatedLabel={PRIVACY_DOCUMENT.updatedLabel}
      downloadHref="/legal/download/privacy"
      downloadName={PRIVACY_DOCUMENT.downloadName}
    >
      <LegalDocumentBody doc={PRIVACY_DOCUMENT} />
    </LegalDocLayout>
  );
}
