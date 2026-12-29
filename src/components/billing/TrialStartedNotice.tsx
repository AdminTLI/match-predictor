"use client";

import { useState } from "react";
import { useBillingMe } from "@/components/billing/useBillingMe";

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function TrialStartedNotice() {
  const { data, refresh } = useBillingMe();
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);

  if (hidden || !data?.showTrialWelcome || !data.introEndsAt) return null;

  async function dismiss() {
    setBusy(true);
    try {
      await fetch("/api/billing/trial-welcome", {
        method: "POST",
        credentials: "same-origin",
      });
      setHidden(true);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[85] flex items-end justify-center bg-slate-950/50 p-4 backdrop-blur-sm sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trial-started-title"
        className="w-full max-w-lg rounded-3xl border border-glass-border bg-background p-6 shadow-xl"
      >
        <h2 id="trial-started-title" className="text-xl font-bold text-foreground">
          Your free trial has started
        </h2>
        <p className="mt-2 text-sm text-muted">
          You have full Oracle access for 14 days, until {formatDate(data.introEndsAt)}. No card is
          needed during the trial. You can choose Pulse, Edge, or Oracle from Billing during the
          trial, or after it ends.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => void dismiss()}
          className="chromatic-cta mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-slate-950 text-sm font-bold text-white disabled:opacity-60 dark:bg-white dark:text-slate-950"
        >
          {busy ? "Saving…" : "Start exploring"}
        </button>
      </div>
    </div>
  );
}
