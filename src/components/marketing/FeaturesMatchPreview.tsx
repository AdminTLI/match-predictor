"use client";

import { GlpmUpcomingFlipCard } from "@/components/glpm/GlpmUpcomingFixturesSection";
import { HorizontalScrollRail } from "@/components/glpm/HorizontalScrollRail";
import { FEATURES_SHOWCASE_MATCHES } from "@/lib/marketing/features-showcase-matches";

/**
 * Home-style match cards for the public features page.
 * Fixtures stay fixed: NAC Breda vs Heracles first, then Manchester City vs Arsenal,
 * Real Madrid vs FC Barcelona, and Ajax vs PSV.
 */
export function FeaturesMatchPreview() {
  return (
    <div>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Sample research cards from four leagues.
      </p>
      <HorizontalScrollRail
        as="ul"
        resetKey={FEATURES_SHOWCASE_MATCHES.length}
        scrollerClassName="features-showcase-rail"
        role="list"
        ariaLabel="Sample research cards"
        leftAriaLabel="Scroll sample cards left"
        rightAriaLabel="Scroll sample cards right"
      >
        {FEATURES_SHOWCASE_MATCHES.map((item, index) => (
          <li
            key={item.match.matchSmId}
            className="features-showcase-card"
            data-hscroll-snap="center"
          >
            <p className="text-center text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
              {item.leagueName}
            </p>
            <div className="h-[30.6rem] w-full">
              <GlpmUpcomingFlipCard
                match={item.match}
                dayTone={(index % 2) as 0 | 1}
                variant="marketing"
              />
            </div>
          </li>
        ))}
      </HorizontalScrollRail>
    </div>
  );
}
