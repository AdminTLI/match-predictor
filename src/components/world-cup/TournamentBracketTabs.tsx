"use client";

import { useState } from "react";
import { TournamentBracketGrid } from "@/components/world-cup/TournamentBracketGrid";
import type { ForecastMatchResult } from "@/lib/world-cup/tournament-simulation";

type View = "actual" | "forecast";

const VIEWS: Array<{ id: View; label: string }> = [
  { id: "actual", label: "What happened" },
  { id: "forecast", label: "Our forecast" },
];

export function TournamentBracketTabs({
  actual,
  forecast,
}: {
  actual: ForecastMatchResult[];
  forecast: ForecastMatchResult[];
}) {
  const [view, setView] = useState<View>("actual");

  return (
    <div>
      <div className="mb-3 flex gap-2" role="group" aria-label="Choose a bracket">
        {VIEWS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => setView(id)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
              view === id
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-500/10 text-slate-600 hover:bg-slate-500/15 dark:text-slate-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <TournamentBracketGrid
        matches={view === "actual" ? actual : forecast}
        linkToPredictor={false}
        showGoals={view === "actual"}
        caption={
          view === "actual"
            ? "Bold = went through. Scores include extra time; level scores were settled on penalties."
            : "Bold = the team we expected to go through."
        }
      />
    </div>
  );
}
