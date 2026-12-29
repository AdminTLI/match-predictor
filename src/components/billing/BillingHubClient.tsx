"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PricingCards } from "@/components/marketing/PricingCards";
import { TurnstileField } from "@/components/auth/TurnstileField";
import type { BillingMeResponse } from "@/components/billing/types";
import {
  PRICING_POST_TRIAL_DISCOUNT_MONTHS,
  PRICING_POST_TRIAL_DISCOUNT_PERCENT,
  PRICING_TRIAL_DAYS,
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
  const [confirming, setConfirming] = useState(false);
  const [cancelReason, setCancelReason] = useState("too_expensive");
  const [cancelNote, setCancelNote] = useState("");
  const [cancelStep, setCancelStep] = useState<"idle" | "reason" | "offer">("idle");
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileEnabled = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());
  const [refundReason, setRefundReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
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

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") !== "sub_success") return;
    setConfirming(true);
    const sessionId = params.get("session_id");
    let tries = 0;
    let cancelled = false;
    const confirmThenRefresh = async () => {
      if (sessionId) {
        await postJson("/api/billing/confirm-checkout", { sessionId });
      }
      if (!cancelled) await refresh({ silent: true });
    };
    void confirmThenRefresh();
    const timer = window.setInterval(() => {
      tries += 1;
      void refresh({ silent: true });
      if (tries >= 8) {
        window.clearInterval(timer);
        setConfirming(false);
      }
    }, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [refresh]);

  useEffect(() => {
    if (data?.planTier) setConfirming(false);
  }, [data?.planTier]);

  useEffect(() => {
    if (cancelStep !== "offer") return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) setCancelStep("reason");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cancelStep, busy]);

  function checkoutConsentReady(): boolean {
    if (!acceptTerms || !withdrawalWaiver) {
      setError(
        "Please agree to the Terms of Use and acknowledge immediate digital access before checkout."
      );
      return false;
    }
    return true;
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
      turnstileToken,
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
  const statusLine = confirming
    ? "Confirming your subscription"
    : data?.introActive
      ? `Free trial · ends ${formatDate(data.introEndsAt)}`
      : data?.needsPayment
        ? "Payment overdue · update your card to continue"
        : data?.paymentGraceActive
          ? "Payment due · access continues for 3 days"
          : data?.planTier
            ? `${tierLabel(data.planTier)} · ${data.billingInterval ?? "monthly"} · ${data.subscriptionStatus ?? "active"}`
            : data?.needsPlanSelection
              ? "Trial ended · choose a plan to continue"
              : "No paid plan yet";

  return (
    <div className="space-y-12">
      {error ? (
        <p className="text-sm font-medium text-rose-600 dark:text-rose-400" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? <p className="text-sm text-foreground">{notice}</p> : null}
      {confirming ? (
        <p className="text-sm text-muted">Confirming your subscription. This page updates when payment is confirmed.</p>
      ) : null}
      {data?.paymentGraceActive ? (
        <p className="text-sm text-amber-700 dark:text-amber-300">
          The renewal payment failed. Update your card within 3 days to keep access.
        </p>
      ) : null}
      {data?.needsPayment ? (
        <p className="text-sm text-rose-600 dark:text-rose-400">
          The extra 3 days have ended. Update your card to restore access.
        </p>
      ) : null}

      <section className="space-y-3" aria-labelledby="billing-plan-heading">
        <h2 id="billing-plan-heading" className="text-lg font-bold text-foreground">
          Your plan
        </h2>
        <p className="text-2xl font-bold tracking-tight text-foreground">
          {data?.introActive
            ? "Free trial (full access)"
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
            {data.introDaysLeft} day{data.introDaysLeft === 1 ? "" : "s"} left on the free trial.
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
            ["Home", features?.allowHome],
            ["Teams", features?.allowTeams],
            ["Predict", features?.allowPredictCore],
            ["Predict Value opportunities", features?.allowPredictValueSection],
            ["xG", features?.allowXg],
            ["Tournaments", features?.allowTournaments],
            ["Value board", features?.allowValueBoardFull],
            ["Portfolio / match tracking", features?.allowPortfolio],
            ["Prediction history", features?.allowHistory],
            ["Home Oracle picks", features?.allowHomeOraclePicks],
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
            {data?.needsPlanSelection || data?.introActive ? "Select your plan" : "Change plan"}
          </h2>
          <p className="max-w-2xl text-sm text-muted">
            {data?.introActive
              ? `Your ${PRICING_TRIAL_DAYS}-day free trial is active. You can start Pulse, Edge, or Oracle now. Paid access begins at checkout.`
              : data?.postTrialOfferEligible
                ? `Choose Pulse, Edge, or Oracle. Monthly plans are ${PRICING_POST_TRIAL_DISCOUNT_PERCENT}% off for ${PRICING_POST_TRIAL_DISCOUNT_MONTHS} months.`
                : data?.needsPlanSelection
                  ? "Choose Pulse, Edge, or Oracle."
                  : "Upgrade or switch tiers anytime. Annual plans renew each year."}
          </p>
        </div>

        <div className="space-y-3 rounded-2xl border border-glass-border bg-surface/50 p-4 text-sm">
          <p className="font-semibold text-foreground">Checkout confirmations</p>
          <p className="text-muted">
            Monthly plans renew each month until you cancel. Annual plans renew each year. The free
            trial does not auto-renew.
            {data?.postTrialOfferEligible
              ? ` Monthly checkout applies ${PRICING_POST_TRIAL_DISCOUNT_PERCENT}% off for ${PRICING_POST_TRIAL_DISCOUNT_MONTHS} months.`
              : ""}{" "}
            Cancel from this page.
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
              <a
                href="/legal/download/terms"
                download="beyondxg-terms.html"
                className="font-semibold text-primary underline"
              >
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

        {turnstileEnabled ? <TurnstileField onToken={setTurnstileToken} /> : null}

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
      </section>

      <section
        className="space-y-4 border-t border-glass-border pt-10"
        aria-labelledby="billing-payment-heading"
      >
        <h2 id="billing-payment-heading" className="text-lg font-bold text-foreground">
          Payment and invoices
        </h2>
        <p className="max-w-2xl text-sm text-muted">
          Update your card or download invoices in the Stripe customer portal. Cancel from this page.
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

      {data?.planTier ? (
        <section className="space-y-4 border-t border-glass-border pt-10">
          <h2 className="text-lg font-bold text-foreground">Cancel plan</h2>
          {cancelStep === "idle" ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-glass-border px-5 text-sm font-bold"
              onClick={() => setCancelStep("reason")}
            >
              Cancel subscription
            </button>
          ) : (
            <div className="space-y-3">
              <label className="block text-sm">
                Reason
                <select
                  className="mt-1 w-full rounded-xl border border-glass-border bg-surface px-3 py-2"
                  value={cancelReason}
                  onChange={(event) => setCancelReason(event.target.value)}
                >
                  <option value="too_expensive">Too expensive</option>
                  <option value="not_using">Not using it enough</option>
                  <option value="missing_feature">Missing a feature</option>
                  <option value="switching">Switching to something else</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <textarea
                className="w-full rounded-xl border border-glass-border bg-surface px-3 py-2 text-sm"
                placeholder="Optional note"
                value={cancelNote}
                onChange={(event) => setCancelNote(event.target.value)}
              />
              {cancelStep === "reason" && data.saveOfferAvailable ? (
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-slate-950 px-5 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
                  onClick={() => setCancelStep("offer")}
                >
                  Continue
                </button>
              ) : null}
              {cancelStep === "reason" && !data.saveOfferAvailable ? (
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center rounded-full border border-glass-border px-5 text-sm font-bold"
                  onClick={() => void submitCancel("confirm")}
                >
                  Confirm cancellation
                </button>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

      <section className="space-y-3 border-t border-glass-border pt-10">
        <h2 className="text-lg font-bold text-foreground">Refund request</h2>
        <p className="text-sm text-muted">
          Refunds are reviewed by support. Record the request here, then email support@beyondxg.com.
        </p>
        <input
          className="w-full rounded-xl border border-glass-border bg-surface px-3 py-2 text-sm"
          placeholder="Reason for the refund request"
          value={refundReason}
          onChange={(event) => setRefundReason(event.target.value)}
        />
        <button
          type="button"
          className="inline-flex min-h-11 items-center rounded-full border border-glass-border px-5 text-sm font-bold"
          onClick={() => void submitRefund()}
        >
          Record refund request
        </button>
      </section>

      {cancelStep === "offer" && data?.saveOfferAvailable ? (
        <div
          className="fixed inset-0 z-[85] flex items-end justify-center bg-slate-950/50 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => {
            if (!busy) setCancelStep("reason");
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="save-offer-title"
            className="w-full max-w-lg rounded-3xl border border-glass-border bg-background p-6 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="save-offer-title" className="text-xl font-bold text-foreground">
              Stay on your plan
            </h2>
            <p className="mt-2 text-sm text-muted">
              {data.billingInterval === "annual"
                ? "Stay, and the next annual renewal is 25% off."
                : "Stay, and the next 3 monthly payments are 25% off."}
            </p>
            {error ? (
              <p className="mt-3 text-sm font-medium text-rose-600 dark:text-rose-400" role="alert">
                {error}
              </p>
            ) : null}
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy !== null}
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-slate-950 px-5 text-sm font-bold text-white disabled:opacity-50 dark:bg-white dark:text-slate-950"
                onClick={() => void submitCancel("accept_offer")}
              >
                {busy === "accept_offer" ? "Applying offer" : "Accept offer"}
              </button>
              <button
                type="button"
                disabled={busy !== null}
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-glass-border px-5 text-sm font-bold text-rose-600 disabled:opacity-50 dark:text-rose-400"
                onClick={() => void submitCancel("confirm")}
              >
                {busy === "confirm" ? "Cancelling" : "Cancel anyway"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );

  async function submitCancel(action: "accept_offer" | "confirm") {
    setBusy(action);
    setError(null);
    const result = await postJson("/api/billing/cancel", {
      action,
      reason: cancelReason,
      note: cancelNote,
    });
    setBusy(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotice(action === "accept_offer" ? "Discount applied. Your plan stays active." : "Cancellation confirmed.");
    setCancelStep("idle");
    await refresh();
  }

  async function submitRefund() {
    setBusy("refund");
    setError(null);
    const result = await postJson("/api/billing/refund-request", { reason: refundReason });
    setBusy(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotice("Refund request recorded. Email support@beyondxg.com to continue.");
    setRefundReason("");
  }
}
