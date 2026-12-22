"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useBillingMe } from "@/components/billing/useBillingMe";

const EXEMPT_PREFIXES = [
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
];

function isExempt(pathname: string): boolean {
  if (pathname === "/" || pathname.startsWith("/api")) return true;
  return EXEMPT_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}

/**
 * Hard gate after intro expiry: force plan selection via /billing.
 */
export function PlanSelectionGate() {
  const pathname = usePathname();
  const router = useRouter();
  const { data, loading } = useBillingMe();

  useEffect(() => {
    if (loading || !data?.needsPlanSelection) return;
    if (isExempt(pathname)) return;
    router.replace("/billing#plans");
  }, [data?.needsPlanSelection, loading, pathname, router]);

  if (loading || !data?.needsPlanSelection || isExempt(pathname)) {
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
          Choose your plan to continue
        </h2>
        <p className="mt-2 text-sm text-muted">
          Your intro access has ended. Select Pulse, Edge, or Oracle to keep using the app. The intro
          does not renew automatically.
        </p>
        <button
          type="button"
          className="chromatic-cta mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-slate-950 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
          onClick={() => router.push("/billing#plans")}
        >
          Select a plan
        </button>
      </div>
    </div>
  );
}
