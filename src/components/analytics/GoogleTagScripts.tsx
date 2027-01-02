import Script from "next/script";
import { GOOGLE_TAG_ID, buildGoogleTagInitScript } from "@/lib/analytics/google-tag";

const googleTagInitScript = buildGoogleTagInitScript();

export function GoogleTagScripts() {
  return (
    <>
      <Script
        id="google-tag-init"
        strategy="beforeInteractive"
        dangerouslySetInnerHTML={{ __html: googleTagInitScript }}
      />
      <Script
        id="google-tag"
        src={`https://www.googletagmanager.com/gtag/js?id=${GOOGLE_TAG_ID}`}
        strategy="beforeInteractive"
      />
    </>
  );
}
