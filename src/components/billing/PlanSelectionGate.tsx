"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useBillingMe } from "@/components/billing/useBillingMe";

const EXEMPT_PREFIXES = [
  "/home",
  "/profile",
  "/billing",
  "/pricing",
  "/login",
  "/signup",
  "/beta",
  "/privacy",
  "/terms",
  "/disclaimer",
  "/cookies",
  "/legal",
  "/faq",
  "/about",
  "/methodology",
  "/features",
  "/guides",
  "/tools",
  "/leagues",
  "/compare",
  "/sources",
  "/performance",
  "/glossary",
];

function isExempt(pathname: string): boolean {
  if (pathname === "/" || pathname.startsWith("/api")) return true;
  return EXEMPT_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}

/**
 * After trial expiry, keep Home and Billing available and send other app pages back to Home.
 */
export function PlanSelectionGate() {
  const pathname = usePathname();
  const router = useRouter();
  const { data, loading } = useBillingMe();

  useEffect(() => {
    if (loading || (!data?.needsPlanSelection && !data?.needsPayment)) return;
    if (isExempt(pathname)) return;
    router.replace("/billing#plans");
  }, [data?.needsPayment, data?.needsPlanSelection, loading, pathname, router]);

  if (loading || (!data?.needsPlanSelection && !data?.needsPayment) || isExempt(pathname)) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/50 p-4 backdrop-blur-sm sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="plan-gate-title"
        className="w-full max-w-lg rounded-3xl border border-glass-border bg-background p-6 shadow-xl"
      >
        <h2 id="plan-gate-title" className="text-xl font-bold text-foreground">
          {data.needsPayment ? "Payment needed to continue" : "Choose your plan to continue"}
        </h2>
        <p className="mt-2 text-sm text-muted">
          {data.needsPayment
            ? "The renewal payment did not go through, and the 3 extra days have ended. Update your card on the billing page to restore access."
            : "Your free trial has ended. Select Pulse, Edge, or Oracle to unlock the rest of the app. Home stays available while you choose."}
        </p>
        <button
          type="button"
          className="chromatic-cta mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-slate-950 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
          onClick={() => router.push("/billing#plans")}
        >
          {data.needsPayment ? "Update payment" : "Select a plan"}
        </button>
      </div>
    </div>
  );
}
