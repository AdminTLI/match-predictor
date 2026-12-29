import type { Metadata } from "next";
import Link from "next/link";
import { BetaApplicationForm } from "@/components/marketing/BetaApplicationForm";
import { DisclaimerBanner } from "@/components/marketing/DisclaimerBanner";
import { BRAND_NAME } from "@/lib/brand";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Join Beta - Create your account",
  description: `Join the ${BRAND_NAME} beta. Submit the short form and we will email you a link to finish account setup, then you can use the research tools.`,
  path: "/beta",
});

export default function BetaPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6 sm:py-12">
      <div>
        <p className="page-hero-eyebrow text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-cyan-400">
          Beta access
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Join the BeyondxG beta
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base">
          Fill in this form and we will email you a link to finish creating your account. After you
          choose a username and password, you can open the research tools. Beta access is free. After
          beta, finishing setup starts a 14-day Oracle trial.
        </p>
        <p className="mt-3 text-sm text-muted">
          Already have an account?{" "}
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
