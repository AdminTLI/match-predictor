"use client";

import Link from "next/link";
import { useBillingMe } from "@/components/billing/useBillingMe";
import {
  PRICING_POST_TRIAL_DISCOUNT_MONTHS,
  PRICING_POST_TRIAL_DISCOUNT_PERCENT,
} from "@/lib/marketing/pricing";

export function TrialEndedHomeNotice() {
  const { data, loading } = useBillingMe();
  if (loading || !data?.needsPlanSelection) return null;

  return (
    <section className="mb-10 rounded-3xl border border-amber-500/30 bg-amber-500/10 px-5 py-5">
      <h2 className="text-lg font-bold text-foreground">Choose a plan to unlock the app</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        Your free trial has ended. Home stays available. Select Pulse, Edge, or Oracle to open the
        other pages. Monthly plans are {PRICING_POST_TRIAL_DISCOUNT_PERCENT}% off for the next{" "}
        {PRICING_POST_TRIAL_DISCOUNT_MONTHS} months.
      </p>
      <Link
        href="/billing#plans"
        className="chromatic-cta mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-slate-950 px-5 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
      >
        Select a plan
      </Link>
    </section>
  );
}
