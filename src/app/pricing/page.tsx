import type { Metadata } from "next";
import Link from "next/link";
import { PricingCards } from "@/components/marketing/PricingCards";
import { BRAND_NAME } from "@/lib/brand";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Pricing - Pulse, Edge, and Oracle plans",
  description: `${BRAND_NAME} beta is free for approved testers. Pulse, Edge, and Oracle tiers are listed here. Prices will be published after beta.`,
  path: "/pricing",
});

export const revalidate = 3600;

export default function PricingPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <section className="mx-auto max-w-3xl text-center">
        <p className="page-hero-eyebrow text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-cyan-400">
          Closed beta
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
          Free in beta
        </h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-400 sm:text-lg">
          Approved testers get access at no charge. Pulse, Edge, and Oracle stay listed below.
          Prices will be published after beta.
        </p>
        <Link
          href="/beta"
          className="chromatic-cta mt-7 inline-flex min-h-12 items-center justify-center rounded-full bg-slate-950 px-8 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
        >
          Join Beta
        </Link>
        <p className="mt-3 text-xs text-muted">
          Request an invite. Sending the form does not create an account. We review applications
          and email selected testers.
        </p>
      </section>

      <div className="mt-14 border-t border-glass-border pt-12">
        <h2 className="text-center text-xl font-bold text-foreground sm:text-2xl">
          Pulse, Edge, and Oracle
        </h2>
        <div className="mt-8">
          <PricingCards hidePrices />
        </div>
      </div>

      <p className="mt-10 text-center text-sm text-muted">
        Already in?{" "}
        <Link href="/billing" className="font-semibold text-primary">
          Billing
        </Link>
      </p>
    </div>
  );
}
