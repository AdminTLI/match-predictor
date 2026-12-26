"use client";

import Link from "next/link";
import { useBillingMe } from "@/components/billing/useBillingMe";

export function NavPlanChip() {
  const { data, loading } = useBillingMe();
  if (loading || !data) return null;

  const label = data.betaAccessOpen
    ? "Beta"
    : data.introActive
      ? "Trial"
      : data.planTier
        ? data.planTier.charAt(0).toUpperCase() + data.planTier.slice(1)
        : data.needsPlanSelection
          ? "Choose plan"
          : null;

  if (!label) return null;

  return (
    <Link
      href="/billing"
      className="inline-flex shrink-0 whitespace-nowrap rounded-full border border-glass-border px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-slate-700 transition hover:bg-black/5 dark:text-slate-200 dark:hover:bg-white/10"
    >
      {label}
    </Link>
  );
}
