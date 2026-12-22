"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PricingCards } from "@/components/marketing/PricingCards";
import type { BillingMeResponse } from "@/components/billing/types";
import {
  PRICING_INTRO_DAYS,
  PRICING_INTRO_PRICE_LABEL,
  getPricingPlan,
  type PricingBilling,
  type PricingPlanId,
} from "@/lib/marketing/pricing";

function tierLabel(tier: string | null | undefined): string {
  if (!tier || tier === "free") return "No active plan";
  const plan = getPricingPlan(tier);
  return plan?.name ?? tier;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "-";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

async function postJson(
  url: string,
  body?: Record<string, unknown>
): Promise<{ url?: string; error?: string }> {
  const res = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as {
    url?: string;
    error?: string;
  };
  if (!res.ok) {
    return { error: json.error || "Request failed" };
  }
  return json;
}

export function BillingHubClient() {
  const [data, setData] = useState<BillingMeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [withdrawalWaiver, setWithdrawalWaiver] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/me", { credentials: "same-origin" });
      const json = (await res.json()) as BillingMeResponse;
      if (!res.ok) {
        setError(json.error || "Unable to load billing");
        setData(null);
        return;
      }
      setData(json);
    } catch {
      setError("Unable to load billing");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  function checkoutConsentReady(): boolean {
    if (!acceptTerms || !withdrawalWaiver) {
      setError(
        "Please agree to the Terms of Use and acknowledge immediate digital access before checkout."
      );
      return false;
    }
    return true;
  }

  async function startIntro() {
    if (!checkoutConsentReady()) return;
    setBusy("intro");
    setError(null);
    const result = await postJson("/api/billing/checkout", {
      mode: "intro",
      acceptTerms,
      withdrawalWaiver,
    });
    setBusy(null);
    if (result.error || !result.url) {
      setError(result.error || "Unable to start intro checkout");
      return;
    }
    window.location.href = result.url;
  }

  async function choosePlan(planId: PricingPlanId, billing: PricingBilling) {
    if (!checkoutConsentReady()) return;
    setBusy(`plan:${planId}`);
    setError(null);
    const result = await postJson("/api/billing/checkout", {
      mode: "subscription",
      plan: planId,
      billing,
      acceptTerms,
      withdrawalWaiver,
    });
    setBusy(null);
    if (result.error || !result.url) {
      setError(result.error || "Unable to start checkout");
      return;
    }
    window.location.href = result.url;
  }

  async function openPortal() {
    setBusy("portal");
    setError(null);
    const result = await postJson("/api/billing/portal");
    setBusy(null);
    if (result.error || !result.url) {
      setError(result.error || "Unable to open portal");
      return;
    }
    window.location.href = result.url;
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-200/80 dark:bg-slate-800" />
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200/60 dark:bg-slate-800/60" />
      </div>
    );
  }

  const features = data?.features;
  const statusLine = data?.introActive
    ? `Intro access · ends ${formatDate(data.introEndsAt)}`
    : data?.planTier
      ? `${tierLabel(data.planTier)} · ${data.billingInterval ?? "monthly"} · ${data.subscriptionStatus ?? "active"}`
      : data?.needsPlanSelection
        ? "Intro ended · choose a plan to continue"
        : "No paid plan yet";

  return (
    <div className="space-y-12">
      {error ? (
        <p className="text-sm font-medium text-rose-600 dark:text-rose-400" role="alert">
          {error}
        </p>
      ) : null}

      <section className="space-y-3" aria-labelledby="billing-plan-heading">
        <h2 id="billing-plan-heading" className="text-lg font-bold text-foreground">
          Your plan
        </h2>
        <p className="text-2xl font-bold tracking-tight text-foreground">
          {data?.introActive
            ? "Intro (full access)"
            : tierLabel(data?.effectiveTier ?? "free")}
        </p>
        <p className="text-sm text-muted">{statusLine}</p>
        {data?.cancelAtPeriodEnd ? (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            Cancels at period end ({formatDate(data.currentPeriodEnd)}).
          </p>
        ) : data?.currentPeriodEnd && data.planTier ? (
          <p className="text-sm text-muted">
            Renews {formatDate(data.currentPeriodEnd)}.
          </p>
        ) : null}
        {data?.introActive && data.introDaysLeft != null ? (
          <p className="text-sm text-primary">
            {data.introDaysLeft} day{data.introDaysLeft === 1 ? "" : "s"} left on intro access.
          </p>
        ) : null}
      </section>

      <section
        className="space-y-4 border-t border-glass-border pt-10"
        aria-labelledby="billing-included-heading"
      >
        <h2 id="billing-included-heading" className="text-lg font-bold text-foreground">
          What&apos;s included
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {[
            ["Live and upcoming", features?.allowLiveUpcoming],
            ["Predict (core)", features?.allowPredictCore],
            ["Predict Value section", features?.allowPredictValueSection],
            ["Value board (partial)", features?.allowValueBoardPartial],
            ["Value board (full columns)", features?.allowValueBoardFull],
            ["Overall + Reliability", features?.allowOverallReliability],
            ["Track matches", features?.allowTrackMatches],
            ["Portfolio / personal tracking", features?.allowPortfolio],
            [
              features?.aiChatComingSoon ? "AI chat (coming soon)" : "AI chat",
              features?.allowAiChat,
            ],
          ].map(([label, on]) => (
            <li
              key={String(label)}
              className={`text-sm ${on ? "text-foreground" : "text-muted"}`}
            >
              <span className="mr-2 inline-block w-4 text-center">
                {on ? "✓" : "·"}
              </span>
              {label}
            </li>
          ))}
        </ul>
      </section>

      <section
        id="plans"
        className="space-y-6 border-t border-glass-border pt-10"
        aria-labelledby="billing-change-heading"
      >
        <div className="space-y-2">
          <h2 id="billing-change-heading" className="text-lg font-bold text-foreground">
            {data?.needsPlanSelection ? "Select your plan" : "Change plan"}
          </h2>
          <p className="max-w-2xl text-sm text-muted">
            {data?.introActive
              ? `Your ${PRICING_INTRO_PRICE_LABEL} / ${PRICING_INTRO_DAYS}-day intro is active. Paid plans unlock after it ends.`
              : data?.ctaHint === "start_intro"
                ? `Start with ${PRICING_INTRO_PRICE_LABEL} for ${PRICING_INTRO_DAYS} days of full access, or subscribe to a plan below.`
                : "Upgrade or switch tiers anytime. Annual billing is 10 months for the first year, then continues month-to-month."}
          </p>
        </div>

        <div className="space-y-3 rounded-2xl border border-glass-border bg-surface/50 p-4 text-sm">
          <p className="font-semibold text-foreground">Checkout confirmations</p>
          <p className="text-muted">
            Monthly plans renew each month until you cancel. Annual plans are prepaid for the first
            year, then continue month-to-month. The intro is a one-time payment and does not
            auto-renew. Checkout may save your card for later plan payments. Cancel in the billing
            portal.
          </p>
          <label className="flex gap-3">
            <input
              type="checkbox"
              checked={acceptTerms}
              onChange={(event) => setAcceptTerms(event.target.checked)}
              className="mt-1"
            />
            <span>
              I agree to the current{" "}
              <Link href="/terms" className="font-semibold text-primary underline">
                Terms of Use
              </Link>
              . I can{" "}
              <a href={"/legal/download/terms"} className="font-semibold text-primary underline">
                download a copy
              </a>
              .
            </span>
          </label>
          <label className="flex gap-3">
            <input
              type="checkbox"
              checked={withdrawalWaiver}
              onChange={(event) => setWithdrawalWaiver(event.target.checked)}
              className="mt-1"
            />
            <span>
              I request immediate digital access and acknowledge that I lose the 14-day withdrawal
              right once access begins.
            </span>
          </label>
        </div>

        {data?.ctaHint === "start_intro" ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void startIntro()}
            className="chromatic-cta inline-flex min-h-11 items-center justify-center rounded-full bg-slate-950 px-6 text-sm font-bold text-white disabled:opacity-60 dark:bg-white dark:text-slate-950"
          >
            {busy === "intro"
              ? "Redirecting…"
              : `Start ${PRICING_INTRO_PRICE_LABEL} / ${PRICING_INTRO_DAYS}-day intro`}
          </button>
        ) : null}

        {!data?.introActive ? (
          <PricingCards
            selectedPlan={data?.planTier ?? null}
            showIntroNote={false}
            onPlanSelect={(planId, billing) => void choosePlan(planId, billing)}
            ctaLabel={(planId) =>
              busy === `plan:${planId}`
                ? "Redirecting…"
                : getPricingPlan(planId)?.cta ?? "Choose plan"
            }
          />
        ) : null}
      </section>

      <section
        className="space-y-4 border-t border-glass-border pt-10"
        aria-labelledby="billing-payment-heading"
      >
        <h2 id="billing-payment-heading" className="text-lg font-bold text-foreground">
          Payment and invoices
        </h2>
        <p className="max-w-2xl text-sm text-muted">
          Update your card, download invoices, or cancel in the Stripe customer portal. Cancel is as
          easy as subscribe.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy !== null || !data?.stripeCustomerId}
            onClick={() => void openPortal()}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-glass-border bg-surface px-5 text-sm font-bold text-foreground hover:bg-surface-hover disabled:opacity-50"
          >
            {busy === "portal" ? "Opening…" : "Open billing portal"}
          </button>
          <Link
            href="/pricing"
            className="inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold text-primary"
          >
            View public pricing
          </Link>
        </div>
      </section>
    </div>
  );
}
