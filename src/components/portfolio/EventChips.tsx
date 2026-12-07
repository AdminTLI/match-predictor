"use client";

import { useMemo, useState } from "react";
import { SheetOverlay } from "@/components/match-predictor/SheetOverlay";
import { usePortfolioOptional } from "@/components/portfolio/PortfolioProvider";
import type { PortfolioPosition, PortfolioSlipItem } from "@/components/portfolio/types";
import {
  resolveTrackerStatus,
  trackerCircleClass,
  trackerStatusLabel,
  type MatchTrackerPhase,
  type TrackerStatus,
} from "@/lib/portfolio/tracker-status";

type MatchEvents = {
  positions: PortfolioPosition[];
  slipItems: PortfolioSlipItem[];
  total: number;
};

type TrackerDot = {
  key: string;
  label: string;
  status: TrackerStatus;
};

function useMatchEvents(matchSmId: number): MatchEvents {
  const portfolio = usePortfolioOptional();
  return useMemo(() => {
    if (!portfolio) return { positions: [], slipItems: [], total: 0 };
    const positions = portfolio.positions.filter(
      (p) => p.matchSmId === matchSmId && p.status !== "archived"
    );
    const slipItems = portfolio.slipItems.filter((s) => s.matchSmId === matchSmId);
    return {
      positions,
      slipItems,
      total: positions.length + slipItems.length,
    };
  }, [portfolio, matchSmId]);
}

function buildTrackerDots({
  positions,
  slipItems,
  phase,
  liveHomeScore,
  liveAwayScore,
}: {
  positions: PortfolioPosition[];
  slipItems: PortfolioSlipItem[];
  phase: MatchTrackerPhase;
  liveHomeScore?: number | null;
  liveAwayScore?: number | null;
}): TrackerDot[] {
  const fromSlip: TrackerDot[] = slipItems.map((item) => ({
    key: `slip-${item.id}`,
    label: item.marketLabel,
    status: resolveTrackerStatus({
      phase,
      rowId: item.rowId,
      homeScore: liveHomeScore,
      awayScore: liveAwayScore,
    }),
  }));

  const fromPositions: TrackerDot[] = positions.map((pos) => ({
    key: pos.id,
    label: pos.marketLabel,
    status: resolveTrackerStatus({
      phase,
      rowId: pos.rowId,
      status: pos.status,
      hit: pos.hit,
      homeScore: liveHomeScore ?? pos.homeScore,
      awayScore: liveAwayScore ?? pos.awayScore,
    }),
  }));

  return [...fromSlip, ...fromPositions];
}

function useMatchTrackerDots(
  matchSmId: number,
  phase: MatchTrackerPhase,
  liveHomeScore?: number | null,
  liveAwayScore?: number | null
): { dots: TrackerDot[]; total: number } {
  const { positions, slipItems, total } = useMatchEvents(matchSmId);
  const dots = useMemo(
    () =>
      buildTrackerDots({
        positions,
        slipItems,
        phase,
        liveHomeScore,
        liveAwayScore,
      }),
    [positions, slipItems, phase, liveHomeScore, liveAwayScore]
  );
  return { dots, total };
}

/** Compact in-card marker: one colored circle per tracked event. */
export function MatchEventBadge({
  matchSmId,
  matchPhase = "pre",
  liveHomeScore,
  liveAwayScore,
  className = "",
}: {
  matchSmId: number;
  matchPhase?: MatchTrackerPhase;
  liveHomeScore?: number | null;
  liveAwayScore?: number | null;
  className?: string;
}) {
  const { dots, total } = useMatchTrackerDots(
    matchSmId,
    matchPhase,
    liveHomeScore,
    liveAwayScore
  );
  const [open, setOpen] = useState(false);

  if (!total) return null;

  const aria = `${total} tracked event${total === 1 ? "" : "s"}`;

  return (
    <span className={className || undefined}>
      <button
        type="button"
        className="inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-1 transition hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 dark:hover:bg-white/10"
        aria-label={`View ${aria}`}
        title="Open tracked events"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
      >
        {dots.map((dot) => (
          <span
            key={dot.key}
            className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${trackerCircleClass(dot.status)}`}
            title={`${dot.label}: ${trackerStatusLabel(dot.status)}`}
          />
        ))}
      </button>
      <EventsSheet
        open={open}
        onClose={() => setOpen(false)}
        dots={dots}
      />
    </span>
  );
}

/** Detailed chip list - prefer MatchEventBadge on dense cards. */
export function MatchEventChips({
  matchSmId,
  matchPhase = "pre",
  liveHomeScore,
  liveAwayScore,
}: {
  matchSmId: number;
  matchPhase?: MatchTrackerPhase;
  liveHomeScore?: number | null;
  liveAwayScore?: number | null;
  maxVisible?: number;
}) {
  return (
    <MatchEventBadge
      matchSmId={matchSmId}
      matchPhase={matchPhase}
      liveHomeScore={liveHomeScore}
      liveAwayScore={liveAwayScore}
    />
  );
}

/** Inline list for live/finished match detail sheets. */
export function TrackedEventsPanel({
  matchSmId,
  matchPhase,
  liveHomeScore,
  liveAwayScore,
}: {
  matchSmId: number;
  matchPhase: MatchTrackerPhase;
  liveHomeScore?: number | null;
  liveAwayScore?: number | null;
}) {
  const { dots, total } = useMatchTrackerDots(
    matchSmId,
    matchPhase,
    liveHomeScore,
    liveAwayScore
  );

  if (!total) return null;

  return (
    <section aria-label="Tracked events" className="space-y-2.5">
      <h3 className="text-xs font-bold uppercase tracking-wide text-muted">
        Tracked events
      </h3>
      <TrackerEventsList dots={dots} />
    </section>
  );
}

function TrackerEventsList({ dots }: { dots: TrackerDot[] }) {
  return (
    <ul className="space-y-2">
      {dots.map((dot) => (
        <li key={dot.key} className="flex items-center gap-2.5">
          <span
            className={`block h-2.5 w-2.5 shrink-0 rounded-full ${trackerCircleClass(dot.status)}`}
            title={trackerStatusLabel(dot.status)}
            aria-label={trackerStatusLabel(dot.status)}
          />
          <p className="min-w-0 flex-1 truncate text-sm font-semibold leading-none text-slate-900 dark:text-white">
            {dot.label}
          </p>
        </li>
      ))}
    </ul>
  );
}

function EventsSheet({
  open,
  onClose,
  dots,
}: {
  open: boolean;
  onClose: () => void;
  dots: TrackerDot[];
}) {
  return (
    <SheetOverlay open={open} onClose={onClose} title="Tracked events">
      <TrackerEventsList dots={dots} />
    </SheetOverlay>
  );
}
