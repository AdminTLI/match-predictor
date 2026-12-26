"use client";

import { GlpmUpcomingFlipCard } from "@/components/glpm/GlpmUpcomingFixturesSection";
import { FEATURES_SHOWCASE_MATCHES } from "@/lib/marketing/features-showcase-matches";

/**
 * Home-style match cards for the public features page.
 * Fixtures stay fixed: Manchester City vs Arsenal, Real Madrid vs FC Barcelona, Ajax vs PSV.
 */
export function FeaturesMatchPreview() {
  return (
    <div>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Sample research cards from three leagues.
      </p>
      <div className="mt-5 grid justify-items-center gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES_SHOWCASE_MATCHES.map((item, index) => (
          <div key={item.match.matchSmId} className="flex w-full max-w-[20rem] flex-col gap-2">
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
          </div>
        ))}
      </div>
    </div>
  );
}
