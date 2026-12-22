import type { Metadata } from "next";
import Link from "next/link";
import { BetaApplicationForm } from "@/components/marketing/BetaApplicationForm";
import { DisclaimerBanner } from "@/components/marketing/DisclaimerBanner";
import { BRAND_NAME } from "@/lib/brand";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Join Beta - Request an invite",
  description: `Request a ${BRAND_NAME} beta invite. This is not account registration. We use a short form to invite testers and learn which features and prices fit different users.`,
  path: "/beta",
});

export default function BetaPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6 sm:py-12">
      <div>
        <p className="page-hero-eyebrow text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-cyan-400">
          Closed beta
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Join the BeyondxG beta
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base">
          Request an invite to test the research tools before public launch. Sending this form does
          not create an account, start a subscription, or unlock the app. We review requests and
          email selected testers.
        </p>
        <p className="mt-3 text-sm text-muted">
          Already invited?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </div>

      <BetaApplicationForm />
      <DisclaimerBanner />
    </div>
  );
}
