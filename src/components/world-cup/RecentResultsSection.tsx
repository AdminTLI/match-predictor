"use client";

import { useState } from "react";
import { MatchDetailBody } from "@/components/glpm/live-scores/MatchDetailBody";
import { SheetOverlay } from "@/components/match-predictor/SheetOverlay";
import { NationalTeamFlag } from "@/components/world-cup/NationalTeamFlag";
import type { TournamentMatchView } from "@/lib/world-cup/tournament-match-view";

export type RecentResultMatch = {
  matchId: string;
  homeName: string;
  awayName: string;
  homeGoals: number | null;
  awayGoals: number | null;
  date: string | null;
  groupCode: string | null;
  roundLabel?: string | null;
  /** How a level knockout tie was settled. */
  resultNote?: string | null;
  /** Everything the match view shows; null when the Opta page was never ingested. */
  view: TournamentMatchView | null;
};

/** Finished tournament games. Tapping one opens the same match view as a league result. */
export function RecentResultsSection({ matches }: { matches: RecentResultMatch[] }) {
  const [openId, setOpenId] = useState<string | null>(null);

  if (matches.length === 0) return null;
  const open = matches.find((m) => m.matchId === openId) ?? null;

  return (
    <>
      <ul className="space-y-2">
        {matches.map((m) => {
          const scoreLabel =
            m.homeGoals != null && m.awayGoals != null ? `${m.homeGoals}-${m.awayGoals}` : "-";
          return (
            <li key={m.matchId} className="wc-recent-result">
              <button
                type="button"
                disabled={!m.view}
                className="wc-recent-result-trigger liquid-glass-pill w-full rounded-xl px-4 py-2.5 text-left text-sm transition-colors enabled:cursor-pointer enabled:hover:bg-slate-500/5"
                onClick={() => setOpenId(m.matchId)}
                aria-haspopup="dialog"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex flex-wrap items-center gap-2 font-medium text-slate-900 dark:text-white">
                    <NationalTeamFlag teamName={m.homeName} side="home" size="xs" />
                    <span>{m.homeName}</span>
                    <span className="tabular-nums text-slate-700 dark:text-slate-200">
                      {scoreLabel}
                    </span>
                    <NationalTeamFlag teamName={m.awayName} side="away" size="xs" />
                    <span>{m.awayName}</span>
                    {m.resultNote ? (
                      <span className="text-xs font-normal text-slate-500">({m.resultNote})</span>
                    ) : null}
                  </span>
                  <span className="text-xs text-slate-500">
                    {m.date}
                    {m.groupCode ? ` · Group ${m.groupCode}` : ""}
                    {m.roundLabel ? ` · ${m.roundLabel}` : ""}
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      <SheetOverlay
        open={open != null}
        onClose={() => setOpenId(null)}
        title={open ? `${open.homeName} v ${open.awayName}` : "Match details"}
        hideHeader
      >
        {open?.view ? (
          <MatchDetailBody
            match={open.view.match}
            national={open.view.national}
            phase="finished"
          />
        ) : null}
      </SheetOverlay>
    </>
  );
}
