"use client";

import { useState } from "react";
import type { LiveScoreMatch } from "@/lib/glpm/live-scores/types";
import { formatCalendarDateLongLocal } from "@/lib/utils/kickoff-display";
import { SheetOverlay } from "@/components/match-predictor/SheetOverlay";
import { MatchEventBadge } from "@/components/portfolio/EventChips";
import { HorizontalScrollRail } from "./HorizontalScrollRail";
import {
  LeagueFlag,
  MatchCrest,
  MatchDetailBody,
  MatchStatusPillCompact,
} from "./live-scores/MatchDetailBody";

function FinishedMatchSummary({
  match,
  variant = "app",
}: {
  match: LiveScoreMatch;
  variant?: "app" | "marketing";
}) {
  const hidePortfolio = variant === "marketing";
  const [open, setOpen] = useState(false);

  return (
    <>
      <article
        className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-glass-border bg-surface/50 transition hover:bg-surface/80"
        aria-label={`${match.homeTeamName} ${match.homeScore} - ${match.awayScore} ${match.awayTeamName}, ${match.statusLabel}`}
      >
        <button
          type="button"
          className={`flex w-full flex-1 flex-col px-2.5 pt-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${
            hidePortfolio ? "pb-2.5" : "pb-1.5"
          }`}
          onClick={() => setOpen(true)}
        >
          <div className="flex items-center justify-center gap-1.5">
            <MatchStatusPillCompact match={match} phase="finished" />
          </div>
          <div className="mt-2 flex items-center justify-center gap-1.5">
            <MatchCrest name={match.homeTeamName} logoUrl={match.homeLogoUrl} size="sm" />
            <p className="font-mono text-base font-bold tabular-nums text-foreground">
              {match.homeScore}
              <span className="mx-0.5 text-muted">-</span>
              {match.awayScore}
            </p>
            <MatchCrest name={match.awayTeamName} logoUrl={match.awayLogoUrl} size="sm" />
          </div>
          <p className="mt-1.5 truncate text-center text-[11px] font-semibold leading-snug text-foreground">
            {match.homeTeamName}
          </p>
          <p className="truncate text-center text-[11px] leading-snug text-muted">
            {match.awayTeamName}
          </p>
          <p className="mt-1 truncate text-center text-[10px] text-muted">{match.leagueName}</p>
        </button>
        {hidePortfolio ? null : (
          <MatchEventBadge
            matchSmId={match.matchSmId}
            matchPhase="finished"
            liveHomeScore={match.homeScore}
            liveAwayScore={match.awayScore}
            className="flex justify-center px-2 pb-2.5"
          />
        )}
      </article>

      <SheetOverlay
        open={open}
        onClose={() => setOpen(false)}
        title={`${match.homeTeamName} ${match.homeScore} - ${match.awayScore} ${match.awayTeamName}`}
        hideHeader
      >
        <MatchDetailBody match={match} phase="finished" variant={variant} />
      </SheetOverlay>
    </>
  );
}

function YesterdayScoreChip({
  match,
  onOpen,
  hidePortfolio = false,
}: {
  match: LiveScoreMatch;
  onOpen: () => void;
  hidePortfolio?: boolean;
}) {
  return (
    <article className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-glass-border bg-surface/50 transition hover:bg-surface/80">
      <button
        type="button"
        onClick={onOpen}
        className={`w-full flex-1 px-3 pt-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${
          hidePortfolio ? "pb-2.5" : "pb-1.5"
        }`}
        aria-label={`${match.leagueName}: ${match.homeTeamName} ${match.homeScore} - ${match.awayScore} ${match.awayTeamName}. Open match details.`}
      >
        <p className="flex items-center justify-center gap-1 truncate text-[10px] font-semibold uppercase tracking-wide text-muted">
          <LeagueFlag iso={match.countryIso} />
          <span className="truncate">{match.leagueName}</span>
        </p>
        <div className="mt-2 flex items-center justify-center gap-2">
          <MatchCrest name={match.homeTeamName} logoUrl={match.homeLogoUrl} size="sm" />
          <p className="font-mono text-lg font-bold tabular-nums text-foreground">
            {match.homeScore}
            <span className="mx-0.5 text-muted">-</span>
            {match.awayScore}
          </p>
          <MatchCrest name={match.awayTeamName} logoUrl={match.awayLogoUrl} size="sm" />
        </div>
        <p className="mt-1.5 truncate text-center text-[11px] font-semibold leading-snug text-foreground">
          {match.homeTeamName}
        </p>
        <p className="truncate text-center text-[11px] leading-snug text-muted">{match.awayTeamName}</p>
      </button>
      {hidePortfolio ? null : (
        <MatchEventBadge
          matchSmId={match.matchSmId}
          matchPhase="finished"
          liveHomeScore={match.homeScore}
          liveAwayScore={match.awayScore}
          className="flex justify-center px-2 pb-2.5"
        />
      )}
    </article>
  );
}

export function HomeMatchdayResults({
  finishedToday,
  yesterday,
  todayDate,
  yesterdayDate,
  variant = "app",
}: {
  finishedToday: LiveScoreMatch[];
  yesterday: LiveScoreMatch[];
  todayDate: string;
  yesterdayDate: string;
  variant?: "app" | "marketing";
}) {
  const [selectedYesterdayId, setSelectedYesterdayId] = useState<number | null>(null);
  const selectedYesterday =
    yesterday.find((m) => m.matchSmId === selectedYesterdayId) ?? null;
  const isMarketing = variant === "marketing";

  if (finishedToday.length === 0 && yesterday.length === 0) return null;

  return (
    <div
      className={
        isMarketing
          ? "mt-10 space-y-6"
          : "mt-12 space-y-6 border-t border-glass-border/80 pt-10"
      }
    >
      {isMarketing ? null : (
        <p className="text-xs text-muted">Tap a result for scorers and prediction vs outcome.</p>
      )}

      {finishedToday.length > 0 ? (
        <section aria-label="Today's finished matches">
          <div className="mb-3">
            <h3 className="text-base font-bold text-foreground">Today&apos;s Results</h3>
            <p className="text-xs text-muted">{formatCalendarDateLongLocal(todayDate)}</p>
          </div>
          <HorizontalScrollRail
            as="ul"
            resetKey={finishedToday.length}
            dataOverflow={finishedToday.length > 4}
            scrollerClassName="home-live-league-rail home-live-league-rail--arrows"
            leftAriaLabel="Scroll today's results left"
            rightAriaLabel="Scroll today's results right"
          >
            {finishedToday.map((match) => (
              <li key={match.matchSmId} className="home-live-league-rail-card">
                <FinishedMatchSummary match={match} variant={variant} />
              </li>
            ))}
          </HorizontalScrollRail>
        </section>
      ) : null}

      {yesterday.length > 0 ? (
        <section aria-label="Yesterday's scores">
          <div className="mb-3">
            <h3 className="text-base font-bold text-foreground">Yesterday</h3>
            <p className="text-xs text-muted">{formatCalendarDateLongLocal(yesterdayDate)}</p>
          </div>
          <HorizontalScrollRail
            as="ul"
            resetKey={yesterday.length}
            scrollerClassName="home-results-rail list-none"
            leftAriaLabel="Scroll yesterday's scores left"
            rightAriaLabel="Scroll yesterday's scores right"
          >
            {yesterday.map((match) => (
              <li key={match.matchSmId} className="home-results-rail-card">
                <YesterdayScoreChip
                  match={match}
                  hidePortfolio={isMarketing}
                  onOpen={() => setSelectedYesterdayId(match.matchSmId)}
                />
              </li>
            ))}
          </HorizontalScrollRail>
          <SheetOverlay
            open={selectedYesterday != null}
            onClose={() => setSelectedYesterdayId(null)}
            title={
              selectedYesterday
                ? `${selectedYesterday.homeTeamName} ${selectedYesterday.homeScore} - ${selectedYesterday.awayScore} ${selectedYesterday.awayTeamName}`
                : "Match details"
            }
            hideHeader
          >
            {selectedYesterday ? (
              <MatchDetailBody
                match={selectedYesterday}
                phase="finished"
                variant={variant}
              />
            ) : null}
          </SheetOverlay>
        </section>
      ) : null}
    </div>
  );
}
