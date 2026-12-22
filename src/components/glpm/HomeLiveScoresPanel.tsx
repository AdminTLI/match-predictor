"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  LiveScoreMatch,
  LiveScoresBoardPayload,
} from "@/lib/glpm/live-scores/types";
import { SheetOverlay } from "@/components/match-predictor/SheetOverlay";
import { MatchEventBadge } from "@/components/portfolio/EventChips";
import { usePortfolioOptional } from "@/components/portfolio/PortfolioProvider";
import { HomeMatchdayResults } from "./HomeMatchdayResults";
import { HorizontalScrollRail } from "./HorizontalScrollRail";
import { matchClockLabel } from "@/lib/glpm/live-scores/clock";
import {
  LeagueFlag,
  MatchCrest,
  MatchDetailBody,
  MatchStatusPillCompact,
} from "./live-scores/MatchDetailBody";

const LIVE_POLL_MS = 30_000;

/** Yesterday-style mini card for live fixtures in a horizontal rail. */
function MiniLiveCard({
  match,
  onOpen,
  showLeague = false,
  showTrackedEvents = true,
}: {
  match: LiveScoreMatch;
  onOpen: () => void;
  showLeague?: boolean;
  showTrackedEvents?: boolean;
}) {
  return (
    <article className="flex h-full min-h-[14rem] min-w-0 flex-col overflow-hidden rounded-2xl border border-glass-border bg-surface/50 transition hover:bg-surface/80">
      <button
        type="button"
        onClick={onOpen}
        className={`flex min-h-0 w-full flex-1 flex-col items-center justify-between gap-2.5 px-3 pt-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 active:scale-[0.995] ${
          showTrackedEvents ? "pb-2" : "pb-3"
        }`}
        aria-label={`${match.homeTeamName} ${match.homeScore} - ${match.awayScore} ${match.awayTeamName}, ${matchClockLabel(match, "live")}. Open match details.`}
      >
        <MatchStatusPillCompact match={match} phase="live" />
        {showLeague ? (
          <p className="flex max-w-full items-center justify-center gap-1 truncate text-[10px] font-semibold uppercase tracking-wide text-muted">
            <LeagueFlag iso={match.countryIso} />
            <span className="truncate">{match.leagueName}</span>
          </p>
        ) : null}
        <div className="flex items-center justify-center gap-2.5">
          <MatchCrest name={match.homeTeamName} logoUrl={match.homeLogoUrl} size="sm" />
          <p className="font-mono text-lg font-bold tabular-nums text-foreground">
            {match.homeScore}
            <span className="mx-0.5 text-muted">-</span>
            {match.awayScore}
          </p>
          <MatchCrest name={match.awayTeamName} logoUrl={match.awayLogoUrl} size="sm" />
        </div>
        <p className="w-full truncate text-center text-[11px] font-semibold leading-snug text-foreground">
          {match.homeTeamName}
        </p>
        <p className="w-full truncate text-center text-[11px] leading-snug text-muted">
          {match.awayTeamName}
        </p>
      </button>
      {showTrackedEvents ? (
        <MatchEventBadge
          matchSmId={match.matchSmId}
          matchPhase="live"
          liveHomeScore={match.homeScore}
          liveAwayScore={match.awayScore}
          className="flex justify-center px-2 pb-3"
        />
      ) : null}
    </article>
  );
}

function groupMatchesByLeague(matches: LiveScoreMatch[]): Array<{
  leagueName: string;
  countryIso: string;
  matches: LiveScoreMatch[];
}> {
  const order: string[] = [];
  const map = new Map<string, { leagueName: string; countryIso: string; matches: LiveScoreMatch[] }>();

  for (const match of matches) {
    const key = `${match.leagueSmId ?? match.leagueName}::${match.leagueName}`;
    const existing = map.get(key);
    if (existing) {
      existing.matches.push(match);
      continue;
    }
    order.push(key);
    map.set(key, {
      leagueName: match.leagueName,
      countryIso: match.countryIso,
      matches: [match],
    });
  }

  return order.map((key) => map.get(key)!);
}

function useLiveScoresBoard(initialBoard: LiveScoresBoardPayload): LiveScoresBoardPayload {
  const [board, setBoard] = useState(initialBoard);

  useEffect(() => {
    setBoard(initialBoard);
  }, [initialBoard]);

  useEffect(() => {
    let cancelled = false;

    const pull = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/glpm/live-scores", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const next = (await res.json()) as LiveScoresBoardPayload;
        if (cancelled || !next || typeof next !== "object") return;
        setBoard(next);
      } catch {
        // Keep the last good board if the poll fails.
      }
    };

    const interval = window.setInterval(() => {
      void pull();
    }, LIVE_POLL_MS);

    const onVisible = () => {
      if (document.visibilityState === "visible") void pull();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return board;
}

export function HomeLiveScoresPanel({
  board: initialBoard,
  variant = "app",
}: {
  board: LiveScoresBoardPayload;
  variant?: "app" | "marketing";
}) {
  const board = useLiveScoresBoard(initialBoard);
  const portfolio = usePortfolioOptional();
  const isPreview = board.source === "placeholder";
  const isMarketing = variant === "marketing";
  const followed = isMarketing ? undefined : portfolio?.followedMatchIds;
  const [selectedMatchId, setSelectedMatchId] = useState<number | null>(null);

  const liveMatches = useMemo(() => {
    return [...board.matches].sort((a, b) => {
      const af = followed?.has(a.matchSmId) ? 1 : 0;
      const bf = followed?.has(b.matchSmId) ? 1 : 0;
      return bf - af;
    });
  }, [board.matches, followed]);

  const followedMatches = useMemo(
    () => (followed ? liveMatches.filter((m) => followed.has(m.matchSmId)) : []),
    [followed, liveMatches]
  );
  const hasFollowed = followedMatches.length > 0;
  const restMatches = hasFollowed
    ? liveMatches.filter((m) => !followed!.has(m.matchSmId))
    : liveMatches;
  const leagueGroups = useMemo(() => groupMatchesByLeague(restMatches), [restMatches]);

  const selectedMatch =
    liveMatches.find((m) => m.matchSmId === selectedMatchId) ??
    board.matches.find((m) => m.matchSmId === selectedMatchId) ??
    null;

  const finishedToday = board.finishedToday ?? [];
  const yesterday = board.yesterday ?? [];
  const hasLive = liveMatches.length > 0;
  const hasResults = finishedToday.length > 0 || yesterday.length > 0;

  const intro = isMarketing
    ? null
    : isPreview
      ? "Preview layout. Tap a match for scorers, cards, and stats."
      : hasLive
        ? hasFollowed
          ? "Followed matches first, then the rest by league. Tap a card for moments and stats."
          : "Live matches grouped by league. Tap a match for moments and stats. This board refreshes about every minute while the tab is open."
        : finishedToday.length > 0
          ? "No matches in play. Tap a finished result for scorers and prediction vs outcome."
          : hasResults
            ? "No live matches right now. Tap a yesterday score below to compare prediction vs outcome."
            : "No live matches right now. Check back around kickoff for scorers, cards, and live stats.";

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <h2 className="type-section-title">Live Scores</h2>
        {hasLive && !isPreview ? (
          <span className="live-status-pill inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.9)]" />
            </span>
            Live
          </span>
        ) : null}
        {isPreview ? (
          <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
            Preview layout
          </span>
        ) : null}
      </div>
      {intro ? <p className="mb-4 text-sm text-muted">{intro}</p> : null}

      {hasLive ? (
        <div className="space-y-5">
          {hasFollowed ? (
            <section aria-label="Followed live matches" className="space-y-2">
              <h3 className="text-sm font-bold text-foreground">Following</h3>
              <HorizontalScrollRail
                as="ul"
                resetKey={followedMatches.length}
                showArrows={false}
                dataOverflow={followedMatches.length > 4}
                scrollerClassName="home-live-league-rail"
                leftAriaLabel="Scroll followed matches left"
                rightAriaLabel="Scroll followed matches right"
              >
                {followedMatches.map((match) => (
                  <li key={`followed-${match.matchSmId}`} className="home-live-league-rail-card">
                    <MiniLiveCard
                      match={match}
                      showLeague
                      showTrackedEvents={!isMarketing}
                      onOpen={() => setSelectedMatchId(match.matchSmId)}
                    />
                  </li>
                ))}
              </HorizontalScrollRail>
            </section>
          ) : null}

          {leagueGroups.length > 0 ? (
            <section
              aria-label={hasFollowed ? "Other live matches by league" : "Live matches by league"}
              className="space-y-4"
            >
              {hasFollowed ? (
                <h3 className="text-sm font-bold text-foreground">All leagues</h3>
              ) : null}
              {leagueGroups.map((group) => (
                <div key={`${group.leagueName}-${group.countryIso}`} className="space-y-2">
                  <div className="flex items-center gap-2 px-0.5">
                    <LeagueFlag iso={group.countryIso} />
                    <h4 className="min-w-0 flex-1 truncate text-xs font-bold uppercase tracking-wide text-foreground">
                      {group.leagueName}
                    </h4>
                  </div>
                  <HorizontalScrollRail
                    as="ul"
                    resetKey={`${group.leagueName}-${group.matches.length}`}
                    showArrows={false}
                    dataOverflow={group.matches.length > 4}
                    scrollerClassName="home-live-league-rail"
                    leftAriaLabel={`Scroll ${group.leagueName} matches left`}
                    rightAriaLabel={`Scroll ${group.leagueName} matches right`}
                  >
                    {group.matches.map((match) => (
                      <li key={match.matchSmId} className="home-live-league-rail-card">
                        <MiniLiveCard
                          match={match}
                          showTrackedEvents={!isMarketing}
                          onOpen={() => setSelectedMatchId(match.matchSmId)}
                        />
                      </li>
                    ))}
                  </HorizontalScrollRail>
                </div>
              ))}
            </section>
          ) : null}
        </div>
      ) : hasResults ? null : (
        <p className="text-sm text-muted">No live matches at the moment.</p>
      )}

      <SheetOverlay
        open={selectedMatch != null}
        onClose={() => setSelectedMatchId(null)}
        title={
          selectedMatch
            ? `${selectedMatch.homeTeamName} ${selectedMatch.homeScore} - ${selectedMatch.awayScore} ${selectedMatch.awayTeamName}`
            : "Match details"
        }
        hideHeader
      >
        {selectedMatch ? (
          <MatchDetailBody match={selectedMatch} phase="live" variant={variant} />
        ) : null}
      </SheetOverlay>

      <HomeMatchdayResults
        finishedToday={finishedToday}
        yesterday={yesterday}
        todayDate={board.todayDate}
        yesterdayDate={board.yesterdayDate}
        variant={variant}
      />
    </div>
  );
}
