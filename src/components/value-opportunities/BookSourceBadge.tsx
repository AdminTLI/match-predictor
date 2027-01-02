"use client";

import type { OddsBookSource } from "@/lib/odds-api/types";

const FILL_STYLE = {
  label: "Fill",
  className:
    "bg-zinc-600/90 text-white ring-zinc-500/35 dark:bg-zinc-500/25 dark:text-zinc-200 dark:ring-zinc-400/30",
};

const SOURCE_STYLES: Partial<
  Record<string, { label: string; className: string }>
> = {
  pinnacle: {
    label: "Pinnacle",
    className:
      "bg-slate-800/90 text-slate-50 ring-slate-600/40 dark:bg-slate-200 dark:text-slate-900 dark:ring-slate-400/30",
  },
  unibet: {
    label: "Unibet",
    className:
      "bg-emerald-600/90 text-white ring-emerald-500/35 dark:bg-emerald-500/25 dark:text-emerald-200 dark:ring-emerald-400/30",
  },
  toto: {
    label: "TOTO",
    className:
      "bg-sky-700/90 text-white ring-sky-500/35 dark:bg-sky-500/25 dark:text-sky-200 dark:ring-sky-400/30",
  },
  upload: {
    label: "Uploaded",
    className:
      "bg-indigo-600/90 text-white ring-indigo-500/35 dark:bg-indigo-500/25 dark:text-indigo-200 dark:ring-indigo-400/30",
  },
  hardrock: { label: "Hard Rock", className: FILL_STYLE.className },
  snai: { label: "SNAI", className: FILL_STYLE.className },
  eplay24: { label: "eplay24", className: FILL_STYLE.className },
  betpoint: { label: "Betpoint", className: FILL_STYLE.className },
  winmasters: { label: "Winmasters", className: FILL_STYLE.className },
  veikkaus: { label: "Veikkaus", className: FILL_STYLE.className },
  sts: { label: "STS", className: FILL_STYLE.className },
  yajuego: { label: "Yajuego", className: FILL_STYLE.className },
  easybet: { label: "EasyBet", className: FILL_STYLE.className },
  tenbet_za: { label: "10Bet", className: FILL_STYLE.className },
  sportium: { label: "Sportium", className: FILL_STYLE.className },
  admiralbet_de: { label: "AdmiralBet", className: FILL_STYLE.className },
  supersport: { label: "SuperSport", className: FILL_STYLE.className },
};

function prettyBookLabel(source: string): string {
  return source
    .split(/[_-]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Badge showing the bookmaker with full platform name. */
export function BookSourceBadge({
  source,
  unibetPreferred,
  labelOverride,
}: {
  source: OddsBookSource | null | undefined;
  /** When true, Unibet beat Pinnacle on this selection. */
  unibetPreferred?: boolean;
  /** Detected company name from uploaded HTML/MHTML (e.g. Unibet). */
  labelOverride?: string | null;
}) {
  if (!source) return null;
  const style = SOURCE_STYLES[source] ?? FILL_STYLE;
  const label =
    (labelOverride?.trim() || null) ??
    (source === "upload" ? "Uploaded" : style.label === "Fill" ? prettyBookLabel(source) : style.label);
  const title =
    source === "upload"
      ? `Filled from uploaded ${label} page (session only - not stored)`
      : source === "toto"
        ? "Toto (PropLine - preferred)"
        : source === "pinnacle"
          ? "Pinnacle (PropLine fill)"
          : source === "unibet" && unibetPreferred
            ? "Unibet longer than Pinnacle - using Unibet"
            : `${label} (PropLine fill)`;

  return (
    <span
      title={title}
      className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ring-1 ring-inset ${style.className}`}
    >
      {label}
    </span>
  );
}

export function OddsSourceLegend() {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
      <span className="font-medium text-foreground/80">Book source</span>
      <span className="inline-flex items-center gap-1">
        <BookSourceBadge source="toto" />
        <span>(primary)</span>
      </span>
      <span className="text-muted/50">·</span>
      <span className="inline-flex items-center gap-1">
        <BookSourceBadge source="pinnacle" />
        <span>(fill)</span>
      </span>
      <span className="text-muted/50">·</span>
      <span className="inline-flex items-center gap-1">
        <BookSourceBadge source="unibet" />
        <span>(fill)</span>
      </span>
      <span className="text-muted/50">·</span>
      <span className="inline-flex items-center gap-1">
        <BookSourceBadge source="hardrock" />
        <span>other books fill missing markets</span>
      </span>
      <span className="text-muted/50">·</span>
      <span className="inline-flex items-center gap-1">
        <BookSourceBadge source="upload" />
        <span>HTML</span>
      </span>
    </div>
  );
}
