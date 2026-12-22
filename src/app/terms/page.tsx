import type { Metadata } from "next";
import { LegalDocLayout } from "@/components/marketing/LegalDocLayout";
import { LegalDocumentBody } from "@/components/marketing/LegalDocumentBody";
import { BRAND_NAME } from "@/lib/brand";
import { TERMS_DOCUMENT } from "@/lib/legal/documents";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Terms - Conditions of use",
  description: `Terms governing use of ${BRAND_NAME}, including beta access, research-only outputs, and paid plans.`,
  path: "/terms",
});

export const revalidate = 86400;

export default function TermsPage() {
  return (
    <LegalDocLayout
      title={TERMS_DOCUMENT.title}
      updatedLabel={TERMS_DOCUMENT.updatedLabel}
      downloadHref="/legal/download/terms"
      downloadName={TERMS_DOCUMENT.downloadName}
    >
      <LegalDocumentBody doc={TERMS_DOCUMENT} />
    </LegalDocLayout>
  );
}
