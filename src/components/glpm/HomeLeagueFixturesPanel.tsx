"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { GlpmUpcomingFlipCard } from "@/components/glpm/GlpmUpcomingFixturesSection";
import { HomeLeagueTabs } from "@/components/glpm/HomeLeagueTabs";
import { HorizontalScrollRail } from "@/components/glpm/HorizontalScrollRail";
import type { GlpmHubUpcomingMatch } from "@/lib/glpm/hub-types";
import {
  isUpcomingFixture,
  matchLocalYmd,
  upcomingWeekWindow,
} from "@/lib/glpm/home-fixtures-window";
import { DISPLAY_LOCALE, formatCalendarDateLongLocal } from "@/lib/utils/kickoff-display";

export type HomeFixturesLeague = {
  leagueName: string;
  competitionId: number | null;
  seasonId: number | null;
  matches: GlpmHubUpcomingMatch[];
};

function parseLocalYmd(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1, 12, 0, 0);
}

function MatchdaySpine({
  day,
  dayTone,
  isFirst,
}: {
  day: string;
  dayTone: 0 | 1;
  isFirst: boolean;
}) {
  const date = parseLocalYmd(day);
  const weekday = date
    .toLocaleDateString(DISPLAY_LOCALE, { weekday: "short" })
    .toUpperCase();
  const dayNum = date.toLocaleDateString(DISPLAY_LOCALE, { day: "numeric" });
  const month = date
    .toLocaleDateString(DISPLAY_LOCALE, { month: "short" })
    .toUpperCase();
  const fullLabel = formatCalendarDateLongLocal(day);

  return (
    <div
      className={`glpm-day-spine glpm-day-tone-${dayTone}`}
      role="separator"
      aria-label={fullLabel}
    >
      <div className="glpm-day-spine-rail glpm-day-spine-rail-top" aria-hidden />
      <div className="glpm-day-spine-board">
        {isFirst ? <span className="glpm-day-spine-tag">Next</span> : null}
        <span className="glpm-day-spine-weekday">{weekday}</span>
        <span className="glpm-day-spine-rule" aria-hidden />
        <span className="glpm-day-spine-date">{dayNum}</span>
        <span className="glpm-day-spine-month">{month}</span>
      </div>
      <div className="glpm-day-spine-rail glpm-day-spine-rail-bottom" aria-hidden />
    </div>
  );
}

export function HomeLeagueFixturesPanel({
  leagues,
  variant = "app",
}: {
  leagues: HomeFixturesLeague[];
  /** Marketing home: no hub link, non-flippable cards with unlock CTA. */
  variant?: "app" | "marketing";
}) {
  const tabs = leagues.map((l) => ({ id: l.leagueName, label: l.leagueName }));
  const [activeId, setActiveId] = useState(tabs[0]?.id ?? "");
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const active = leagues.find((l) => l.leagueName === activeId) ?? leagues[0] ?? null;
  const upcomingMatches = useMemo(
    () => (active ? active.matches.filter((m) => isUpcomingFixture(m, now)) : []),
    [active, now]
  );

  const dayWindow = useMemo(
    () => upcomingWeekWindow(upcomingMatches, now),
    [now, upcomingMatches]
  );

  const byDay = useMemo(() => {
    const map = new Map<string, GlpmHubUpcomingMatch[]>();
    for (const day of dayWindow) map.set(day, []);
    for (const m of upcomingMatches) {
      const ymd = matchLocalYmd(m);
      if (!ymd || !map.has(ymd)) continue;
      map.get(ymd)!.push(m);
    }
    for (const [, list] of map) {
      list.sort((a, b) => {
        const ka = a.kickoffAt ?? a.date ?? "";
        const kb = b.kickoffAt ?? b.date ?? "";
        return ka.localeCompare(kb);
      });
    }
    return map;
  }, [dayWindow, upcomingMatches]);

  const hubHref =
    active?.competitionId != null
      ? `/league?competitionId=${active.competitionId}${
          active.seasonId != null ? `&seasonId=${active.seasonId}` : ""
        }`
      : "/league";

  const slotCount = useMemo(() => {
    let count = 0;
    for (const day of dayWindow) {
      count += 1 + (byDay.get(day)?.length ?? 0);
    }
    return count;
  }, [byDay, dayWindow]);

  const isMarketing = variant === "marketing";

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="type-section-title">Upcoming Fixtures</h2>
        {isMarketing ? (
          <Link
            href="/beta"
            className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden />
            Unlock All Markets
          </Link>
        ) : (
          <Link href={hubHref} className="shrink-0 text-sm font-semibold text-primary hover:underline">
            League xG →
          </Link>
        )}
      </div>
      {tabs.length ? (
        <HomeLeagueTabs
          leagues={tabs}
          activeId={active?.leagueName ?? activeId}
          onSelect={setActiveId}
          ariaLabel="Fixture leagues"
        />
      ) : null}

      <div className="mt-4 min-w-0" role="tabpanel">
        {!active ? (
          <p className="text-sm text-muted">No leagues available yet.</p>
        ) : !active.competitionId ? (
          <p className="text-sm text-muted">
            This league is not ready yet. Ingest season data to unlock fixtures.
          </p>
        ) : dayWindow.length === 0 ? (
          <p className="text-sm text-muted">No upcoming fixtures for this league.</p>
        ) : (
          <HorizontalScrollRail
            // Remount on league change so horizontal scroll resets to the first matchday.
            key={active.leagueName}
            resetKey={`${active.leagueName}-${slotCount}`}
            scrollerClassName="glpm-fixtures-rail"
            role="list"
            ariaLabel="Upcoming fixtures by match day"
            leftAriaLabel="Scroll upcoming fixtures left"
            rightAriaLabel="Scroll upcoming fixtures right"
          >
            {dayWindow.map((day, dayIndex) => {
              const matches = byDay.get(day) ?? [];
              const dayTone = (dayIndex % 2 === 0 ? 0 : 1) as 0 | 1;
              return (
                <Fragment key={`${active.leagueName}-${day}`}>
                  <MatchdaySpine day={day} dayTone={dayTone} isFirst={dayIndex === 0} />
                  {matches.map((m) => (
                    <div
                      key={m.matchSmId}
                      className="glpm-fixtures-rail-slot"
                      data-hscroll-snap="center"
                      role="listitem"
                    >
                      <GlpmUpcomingFlipCard
                        match={m}
                        seasonId={active.seasonId}
                        competitionId={active.competitionId}
                        dayTone={dayTone}
                        variant={variant}
                      />
                    </div>
                  ))}
                </Fragment>
              );
            })}
          </HorizontalScrollRail>
        )}
      </div>
    </div>
  );
}
