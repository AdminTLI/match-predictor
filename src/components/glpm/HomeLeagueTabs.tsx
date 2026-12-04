"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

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

const SCROLL_STEP_RATIO = 0.7;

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
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const maxLeft = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    const left = scroller.scrollLeft;
    setCanScrollLeft(left > 2);
    setCanScrollRight(left < maxLeft - 2);
  }, []);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;

    updateScrollState();
    scroller.addEventListener("scroll", updateScrollState, { passive: true });
    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => updateScrollState())
        : null;
    resizeObserver?.observe(scroller);
    window.addEventListener("resize", updateScrollState);

    return () => {
      scroller.removeEventListener("scroll", updateScrollState);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [leagues.length, updateScrollState]);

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
    // Recompute after smooth scroll settles.
    const timer = window.setTimeout(updateScrollState, 280);
    return () => window.clearTimeout(timer);
  }, [activeId, leagues.length, updateScrollState]);

  function scrollByPage(direction: -1 | 1) {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const delta = Math.max(160, scroller.clientWidth * SCROLL_STEP_RATIO) * direction;
    if (typeof scroller.scrollBy === "function") {
      scroller.scrollBy({ left: delta, behavior: "smooth" });
    } else {
      scroller.scrollLeft += delta;
    }
  }

  return (
    <div className="relative min-w-0">
      {canScrollLeft ? (
        <button
          type="button"
          aria-label={`Scroll ${ariaLabel} left`}
          onClick={() => scrollByPage(-1)}
          className="absolute left-0 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-glass-border bg-background/95 text-foreground shadow-sm backdrop-blur-sm transition hover:bg-surface"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
      {canScrollRight ? (
        <button
          type="button"
          aria-label={`Scroll ${ariaLabel} right`}
          onClick={() => scrollByPage(1)}
          className="absolute right-0 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-glass-border bg-background/95 text-foreground shadow-sm backdrop-blur-sm transition hover:bg-surface"
        >
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      ) : null}

      <div
        className={`pointer-events-none absolute inset-y-0 left-0 z-[1] w-8 bg-gradient-to-r from-[var(--surface)] to-transparent transition-opacity ${
          canScrollLeft ? "opacity-100" : "opacity-0"
        }`}
        aria-hidden
      />
      <div
        className={`pointer-events-none absolute inset-y-0 right-0 z-[1] w-8 bg-gradient-to-l from-[var(--surface)] to-transparent transition-opacity ${
          canScrollRight ? "opacity-100" : "opacity-0"
        }`}
        aria-hidden
      />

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
    </div>
  );
}
