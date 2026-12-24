"use client";

import { Fragment, useMemo } from "react";
import { GlpmUpcomingFlipCard } from "@/components/glpm/GlpmUpcomingFixturesSection";
import { HorizontalScrollRail } from "@/components/glpm/HorizontalScrollRail";
import { MatchdaySpine } from "@/components/glpm/MatchdaySpine";
import type { GlpmHubUpcomingMatch } from "@/lib/glpm/hub-types";
import { groupUpcomingMatchesByDay } from "@/lib/glpm/upcoming-match-days";

export function TeamUpcomingFixturesRail({
  matches,
  seasonId,
  competitionId,
}: {
  matches: GlpmHubUpcomingMatch[];
  seasonId?: number | null;
  competitionId?: number | null;
}) {
  const days = useMemo(() => groupUpcomingMatchesByDay(matches), [matches]);
  const slotCount = days.reduce((count, group) => count + 1 + group.matches.length, 0);

  return (
    <HorizontalScrollRail
      resetKey={`${matches.map((match) => match.matchSmId).join("-")}-${slotCount}`}
      scrollerClassName="glpm-fixtures-rail"
      role="list"
      ariaLabel="Upcoming matches"
      leftAriaLabel="Scroll upcoming matches left"
      rightAriaLabel="Scroll upcoming matches right"
    >
      {days.map((group, dayIndex) => {
        const dayTone = (dayIndex % 2 === 0 ? 0 : 1) as 0 | 1;
        return (
          <Fragment key={group.day ?? `undated-${dayIndex}`}>
            {group.day ? (
              <MatchdaySpine day={group.day} dayTone={dayTone} isFirst={dayIndex === 0} />
            ) : null}
            {group.matches.map((match) => (
              <div
                key={match.matchSmId}
                className="glpm-fixtures-rail-slot"
                data-hscroll-snap="center"
                role="listitem"
              >
                <GlpmUpcomingFlipCard
                  match={match}
                  seasonId={seasonId}
                  competitionId={competitionId}
                  dayTone={dayTone}
                />
              </div>
            ))}
          </Fragment>
        );
      })}
    </HorizontalScrollRail>
  );
}
