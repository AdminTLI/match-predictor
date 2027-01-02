"use client";

import { COOKIE_SETTINGS_EVENT } from "@/lib/analytics/google-tag";

export function CookieSettingsButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT))}
      className="inline-flex min-h-11 items-center justify-center rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-hover"
    >
      Change cookie settings
    </button>
  );
}
