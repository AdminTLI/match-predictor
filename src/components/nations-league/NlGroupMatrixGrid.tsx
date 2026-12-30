import { leagueTierFromGroupCode } from "@/lib/nations-league/group-draw";
import { nlGroupOutcome, type NlGroupOutcome } from "@/lib/nations-league/league-phase-recap";
import type { GroupStandingRow } from "@/lib/world-cup/standings";

const OUTCOMES: Record<
  Exclude<NlGroupOutcome, null>,
  { legend: string; swatch: string; row: string }
> = {
  "quarter-final": {
    legend: "Quarter-finals",
    swatch: "bg-sky-500/70",
    row: "border-l-2 border-sky-500/60 bg-sky-500/5",
  },
  promoted: {
    legend: "Promoted",
    swatch: "bg-emerald-500/70",
    row: "border-l-2 border-emerald-500/60 bg-emerald-500/5",
  },
  "play-off": {
    legend: "Play-off in March",
    swatch: "bg-amber-500/70",
    row: "border-l-2 border-amber-500/60 bg-amber-500/5",
  },
  relegated: {
    legend: "Relegated",
    swatch: "bg-rose-500/60",
    row: "border-l-2 border-rose-500/50 bg-rose-500/5",
  },
};

export function NlGroupMatrixGrid({
  groupMatrix,
  showOutcomes,
}: {
  groupMatrix: Record<string, GroupStandingRow[]>;
  /** Only once every group game is played; positions decide nothing before that. */
  showOutcomes: boolean;
}) {
  const codes = Object.keys(groupMatrix).sort();
  const tiers = ["A", "B", "C", "D"] as const;

  return (
    <div className="space-y-8">
      {showOutcomes ? (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          {Object.values(OUTCOMES).map((o) => (
            <li key={o.legend} className="flex items-center gap-1.5">
              <span className={`inline-block h-3 w-1 rounded-sm ${o.swatch}`} aria-hidden />
              <span>{o.legend}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {tiers.map((tier) => {
        const tierCodes = codes.filter((c) => leagueTierFromGroupCode(c) === tier);
        if (!tierCodes.length) return null;
        return (
          <section key={tier}>
            <h3 className="mb-3 text-base font-bold text-slate-900 dark:text-white">
              League {tier}
            </h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {tierCodes.map((code) => (
                <div
                  key={code}
                  className="liquid-glass-pill min-w-0 overflow-hidden rounded-2xl px-3 py-3 sm:px-4"
                >
                  <h4 className="mb-2 text-sm font-bold text-slate-900 dark:text-white">
                    Group {code}
                  </h4>
                  <table className="w-full min-w-0 table-fixed text-xs">
                    <thead>
                      <tr className="text-left text-slate-500">
                        <th className="w-6 pb-1 pl-1.5">#</th>
                        <th className="pb-1">Team</th>
                        <th className="w-8 pb-1 text-right">Pts</th>
                        <th className="w-8 pb-1 text-right">GD</th>
                      </tr>
                    </thead>
                    <tbody>
                      {groupMatrix[code].map((row) => {
                        const outcome = showOutcomes ? nlGroupOutcome(row, tier) : null;
                        return (
                          <tr key={row.teamId} className={outcome ? OUTCOMES[outcome].row : ""}>
                            <td className="py-1 pl-1.5 text-slate-500">{row.rank}</td>
                            <td className="break-words py-1 font-medium text-slate-800 dark:text-slate-100">
                              {row.teamName}
                              {outcome ? (
                                <span className="sr-only"> ({OUTCOMES[outcome].legend})</span>
                              ) : null}
                            </td>
                            <td className="py-1 text-right font-semibold">{row.points}</td>
                            <td className="py-1 text-right text-slate-500">
                              {row.goalDifference > 0 ? "+" : ""}
                              {row.goalDifference}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
