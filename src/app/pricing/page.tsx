import type { Metadata } from "next";
import Link from "next/link";
import { PricingCards } from "@/components/marketing/PricingCards";
import { BRAND_NAME } from "@/lib/brand";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Pricing - Subscription plans",
  description: `${BRAND_NAME} beta is free. Join the beta, finish setup from email, then open the app. Subscription plans are listed here. Prices will be published after beta.`,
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
          Free in Beta
        </h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-400 sm:text-lg">
          Join the beta and get access at no charge. Subscription plans stay listed below.
          After beta, new accounts get a 2-week free trial, then 50% off monthly plans for 3 months.
        </p>
        <Link
          href="/beta"
          className="chromatic-cta mt-7 inline-flex min-h-12 items-center justify-center rounded-full bg-slate-950 px-8 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
        >
          Join Beta
        </Link>
        <p className="mt-3 text-xs text-muted">
          Finish setup from the email we send. Beta access is free.
        </p>
      </section>

      <div className="mt-14">
        <h2 className="text-center text-xl font-bold text-foreground sm:text-2xl">
          Subscription plans
        </h2>
        <div className="mt-8">
          <PricingCards hidePrices />
        </div>
        <p className="mx-auto mt-8 max-w-2xl text-center text-sm text-slate-600 dark:text-slate-400">
          After beta ends, you get a 2-week free trial to try the product and choose a
          subscription. After the trial, monthly plans are 50% off for 3 months.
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
