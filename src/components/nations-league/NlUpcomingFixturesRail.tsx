"use client";

import { Fragment, useMemo, useSyncExternalStore } from "react";
import {
  GlpmUpcomingFlipCard,
  type NationalCardOptions,
} from "@/components/glpm/GlpmUpcomingFixturesSection";
import { HorizontalScrollRail } from "@/components/glpm/HorizontalScrollRail";
import { MatchdaySpine } from "@/components/glpm/MatchdaySpine";
import type { GlpmHubUpcomingMatch, GlpmHubWeather } from "@/lib/glpm/hub-types";
import { groupUpcomingMatchesByDay } from "@/lib/glpm/upcoming-match-days";

export type NlUpcomingFixture = {
  id: string;
  homeName: string;
  awayName: string;
  date: string | null;
  kickoffAt: string | null;
  venue: string;
  weather: GlpmHubWeather;
  prediction: GlpmHubUpcomingMatch["prediction"];
  card: NationalCardOptions;
};

const subscribeNever = () => () => {};

/** Same rail and cards as the club leagues, fed with Nations League games. */
export function NlUpcomingFixturesRail({ fixtures }: { fixtures: NlUpcomingFixture[] }) {
  // The server does not know the viewer's timezone, so the first paint uses Central European time.
  const inBrowser = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false
  );

  const days = useMemo(
    () =>
      groupUpcomingMatchesByDay(
        fixtures.map((f, index) => ({
          // Position in the list, only used for order and lookup. These games have no SportMonks id.
          matchSmId: index,
          homeName: f.homeName,
          awayName: f.awayName,
          homeTeamSmId: 0,
          awayTeamSmId: 0,
          date: f.date,
          kickoffAt: inBrowser ? f.kickoffAt : null,
          venue: f.venue,
          gameweek: null,
          prediction: f.prediction,
          predictionPriorSeason: null,
          predictionSeasonLabel: null,
          predictionPriorSeasonLabel: null,
          predictionSource: null,
          weather: f.weather,
        }))
      ),
    [fixtures, inBrowser]
  );

  return (
    <HorizontalScrollRail
      resetKey={fixtures.length}
      scrollerClassName="glpm-fixtures-rail"
      role="list"
      ariaLabel="Upcoming matches by match day"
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
            {group.matches.map((match) => {
              const fixture = fixtures[match.matchSmId]!;
              return (
                <div
                  key={fixture.id}
                  className="glpm-fixtures-rail-slot"
                  data-hscroll-snap="center"
                  role="listitem"
                >
                  <GlpmUpcomingFlipCard
                    match={match}
                    dayTone={dayTone}
                    national={{
                      ...fixture.card,
                      kickoffLabel: inBrowser ? null : fixture.card.kickoffLabel,
                    }}
                  />
                </div>
              );
            })}
          </Fragment>
        );
      })}
    </HorizontalScrollRail>
  );
}
