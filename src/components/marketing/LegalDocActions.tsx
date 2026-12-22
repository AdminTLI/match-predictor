"use client";

import Link from "next/link";

export function LegalDocActions({
  downloadHref,
  downloadName,
}: {
  downloadHref: string;
  downloadName: string;
}) {
  return (
    <div className="no-print mt-4 flex flex-wrap gap-3 text-sm font-semibold">
      <a
        href={downloadHref}
        download={downloadName}
        className="inline-flex min-h-10 items-center rounded-full border border-glass-border bg-surface px-4 text-foreground"
      >
        Download a copy
      </a>
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex min-h-10 items-center rounded-full border border-glass-border bg-surface px-4 text-foreground"
      >
        Print or save as PDF
      </button>
      <Link href="/terms" className="inline-flex min-h-10 items-center text-primary">
        Terms
      </Link>
    </div>
  );
}
