"use client";

import Link from "next/link";

export function UpgradePrompt({
  title,
  body,
  href = "/billing#plans",
  cta = "Unlock on Billing",
  className = "",
}: {
  title: string;
  body: string;
  href?: string;
  cta?: string;
  className?: string;
}) {
  return (
    <div className={`py-8 text-center ${className}`.trim()}>
      <p className="text-lg font-bold text-foreground">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">{body}</p>
      <Link
        href={href}
        className="chromatic-cta mt-5 inline-flex min-h-11 items-center justify-center rounded-full bg-slate-950 px-6 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
      >
        {cta}
      </Link>
    </div>
  );
}

export function UnlockOverlay({
  href = "/billing#plans",
  label = "Unlock",
}: {
  href?: string;
  label?: string;
}) {
  return (
    <Link
      href={href}
      className="absolute inset-0 z-10 flex items-center justify-center bg-background/55 backdrop-blur-[2px]"
    >
      <span className="rounded-full border border-glass-border bg-surface px-3 py-1 text-xs font-bold uppercase tracking-wide text-foreground">
        {label}
      </span>
    </Link>
  );
}
