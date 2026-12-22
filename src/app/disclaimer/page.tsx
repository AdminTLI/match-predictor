import type { Metadata } from "next";
import { LegalDocLayout } from "@/components/marketing/LegalDocLayout";
import { LegalDocumentBody } from "@/components/marketing/LegalDocumentBody";
import { BRAND_NAME } from "@/lib/brand";
import { DISCLAIMER_DOCUMENT } from "@/lib/legal/documents";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Disclaimer - Research only",
  description: `${BRAND_NAME} disclaimer: research estimates only, not betting advice. 18+.`,
  path: "/disclaimer",
});

export const revalidate = 86400;

export default function DisclaimerPage() {
  return (
    <LegalDocLayout
      title={DISCLAIMER_DOCUMENT.title}
      updatedLabel={DISCLAIMER_DOCUMENT.updatedLabel}
      downloadHref="/legal/download/disclaimer"
      downloadName={DISCLAIMER_DOCUMENT.downloadName}
    >
      <LegalDocumentBody doc={DISCLAIMER_DOCUMENT} />
    </LegalDocLayout>
  );
}
