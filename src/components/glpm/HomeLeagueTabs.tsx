"use client";

import { useEffect, useRef } from "react";

export type HomeLeagueTab = {
  id: string;
  label: string;
  /** Optional shorter chip label for narrow screens. */
  shortLabel?: string;
};

/** Compact labels so eight leagues still fit a phone-width strip. */
const DEFAULT_SHORT_LABELS: Record<string, string> = {
  "Premier League": "EPL",
  Championship: "Champ",
  "Eerste Divisie": "Eerste",
  Ekstraklasa: "Ekstra",
};

export function HomeLeagueTabs({
  leagues,
  activeId,
  onSelect,
  ariaLabel,
}: {
  leagues: HomeLeagueTab[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel: string;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const scroller = scrollerRef.current;
    const active = activeRef.current;
    if (!scroller || !active) return;

    const scrollerBox = scroller.getBoundingClientRect();
    const activeBox = active.getBoundingClientRect();
    const nextLeft =
      scroller.scrollLeft +
      (activeBox.left - scrollerBox.left) -
      (scrollerBox.width - activeBox.width) / 2;
    const maxLeft = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    const clamped = Math.max(0, Math.min(nextLeft, maxLeft));

    if (typeof scroller.scrollTo === "function") {
      scroller.scrollTo({ left: clamped, behavior: "smooth" });
    } else {
      scroller.scrollLeft = clamped;
    }
  }, [activeId, leagues.length]);

  return (
    <div
      ref={scrollerRef}
      className="touch-scroll-x scroll-smooth -mx-1 flex gap-1.5 px-1 pb-1"
      role="tablist"
      aria-label={ariaLabel}
    >
      {leagues.map((league) => {
        const active = league.id === activeId;
        const short =
          league.shortLabel ??
          DEFAULT_SHORT_LABELS[league.label] ??
          DEFAULT_SHORT_LABELS[league.id] ??
          null;
        return (
          <button
            key={league.id}
            ref={active ? activeRef : undefined}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={league.label}
            title={league.label}
            id={`league-tab-${ariaLabel.replace(/\s+/g, "-").toLowerCase()}-${league.id}`}
            onClick={() => onSelect(league.id)}
            className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              active
                ? "bg-slate-950 text-white dark:bg-white dark:text-slate-950"
                : "border border-glass-border bg-surface/70 text-slate-600 hover:bg-surface dark:text-slate-300"
            }`}
          >
            {short ? (
              <>
                <span className="sm:hidden">{short}</span>
                <span className="hidden sm:inline">{league.label}</span>
              </>
            ) : (
              league.label
            )}
          </button>
        );
      })}
    </div>
  );
}
