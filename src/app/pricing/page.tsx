import type { Metadata } from "next";
import Link from "next/link";
import { PricingCards } from "@/components/marketing/PricingCards";
import { BRAND_NAME } from "@/lib/brand";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Pricing - Subscription plans",
  description: `${BRAND_NAME} plans: Pulse, Edge, and Oracle. After beta, a 14-day Oracle trial starts when you finish setup. Prices include VAT.`,
  path: "/pricing",
});

export const revalidate = 3600;

export default function PricingPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <section className="mx-auto max-w-3xl text-center">
        <p className="page-hero-eyebrow text-xs font-bold tracking-widest text-indigo-600 dark:text-cyan-400">
          BETA NOW OPEN
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
          Free in Beta
        </h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-400 sm:text-lg">
          Join the beta and gain access to Oracle-tier features for 14 days, free of charge.
        </p>
        <Link
          href="/beta"
          className="chromatic-cta mt-7 inline-flex min-h-12 items-center justify-center rounded-full bg-slate-950 px-8 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
        >
          Join Beta
        </Link>
        <p className="mt-3 text-xs text-muted">
          Beta access is free for first time users.
        </p>
      </section>

      <div className="mt-14">
        <h2 className="text-center text-xl font-bold text-foreground sm:text-2xl">
          Subscription Plans
        </h2>
        <div className="mt-8">
          <PricingCards />
        </div>
        <p className="mx-auto mt-8 max-w-2xl text-center text-sm text-slate-600 dark:text-slate-400">
          Access to the free trial requires <strong className="font-semibold text-slate-800 dark:text-slate-200">no</strong> card. Prices are inclusive of VAT.
        </p>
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
