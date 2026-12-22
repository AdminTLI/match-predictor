import Link from "next/link";
import type { ReactNode } from "react";
import { LegalDocActions } from "@/components/marketing/LegalDocActions";
import { BRAND_NAME } from "@/lib/brand";
import { LEGAL_CONTACT_EMAIL, legalIdentityLine } from "@/lib/legal/identity";

type LegalDocLayoutProps = {
  eyebrow?: string;
  title: string;
  children: ReactNode;
  updatedLabel?: string;
  downloadHref?: string;
  downloadName?: string;
};

export function LegalDocLayout({
  eyebrow = "Legal",
  title,
  children,
  updatedLabel,
  downloadHref,
  downloadName,
}: LegalDocLayoutProps) {
  return (
    <div className="legal-doc mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <p className="page-hero-eyebrow text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-cyan-400">
        {eyebrow}
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">{title}</h1>
      {updatedLabel ? <p className="mt-2 text-xs text-muted">{updatedLabel}</p> : null}
      <p className="mt-2 text-xs text-muted">{legalIdentityLine()}</p>
      {downloadHref && downloadName ? (
        <LegalDocActions downloadHref={downloadHref} downloadName={downloadName} />
      ) : null}
      <div className="mt-8 space-y-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        {children}
      </div>
      <p className="mt-6 text-xs text-muted">
        Questions? Contact {BRAND_NAME} at{" "}
        <a
          href={`mailto:${LEGAL_CONTACT_EMAIL}`}
          className="font-semibold text-indigo-600 dark:text-cyan-400"
        >
          {LEGAL_CONTACT_EMAIL}
        </a>
        .
      </p>
      <div className="no-print mt-4 flex flex-wrap gap-4 text-sm font-semibold text-indigo-600 dark:text-cyan-400">
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/cookies">Cookies</Link>
        <Link href="/disclaimer">Disclaimer</Link>
        <Link href="/">Back home</Link>
      </div>
    </div>
  );
}
