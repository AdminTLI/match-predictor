"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  COOKIE_SETTINGS_EVENT,
  applyAnalyticsConsent,
  readAnalyticsConsent,
  writeAnalyticsConsent,
  type AnalyticsConsent,
} from "@/lib/analytics/google-tag";

export function CookieConsentBanner() {
  const [choice, setChoice] = useState<AnalyticsConsent | null | "unknown">("unknown");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const stored = readAnalyticsConsent();
    setChoice(stored);
    setOpen(stored === null);

    function reopen() {
      setOpen(true);
    }
    window.addEventListener(COOKIE_SETTINGS_EVENT, reopen);
    return () => window.removeEventListener(COOKIE_SETTINGS_EVENT, reopen);
  }, []);

  function save(next: AnalyticsConsent) {
    writeAnalyticsConsent(next);
    applyAnalyticsConsent(next);
    setChoice(next);
    setOpen(false);
  }

  if (!open || choice === "unknown") return null;

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-50 border-t border-glass-border bg-[var(--glass-nav-bg)] px-4 py-4 shadow-[0_-8px_24px_rgba(15,23,42,0.12)] backdrop-blur-md sm:px-6"
      role="dialog"
      aria-labelledby="cookie-consent-title"
      aria-describedby="cookie-consent-copy"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p id="cookie-consent-title" className="text-sm font-bold text-foreground">
            Analytics cookies
          </p>
          <p id="cookie-consent-copy" className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            We use a necessary session cookie to keep you signed in. Optional Google Analytics
            cookies help us see which pages are used. Ads stay off. Read the{" "}
            <Link href="/cookies" className="font-semibold text-indigo-600 underline dark:text-cyan-400">
              Cookie notice
            </Link>
            .
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => save("denied")}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-hover"
          >
            Necessary only
          </button>
          <button
            type="button"
            onClick={() => save("granted")}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-slate-950 px-5 py-2.5 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
          >
            Accept analytics
          </button>
        </div>
      </div>
    </div>
  );
}
