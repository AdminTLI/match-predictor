import { NationalTeamFlag } from "@/components/world-cup/NationalTeamFlag";
import { TournamentBracketTabs } from "@/components/world-cup/TournamentBracketTabs";
import { buildActualBracketMatches, type WorldCupPodium } from "@/lib/world-cup/tournament-conclusion";
import {
  buildOriginalForecastBracket,
  compareRounds,
  getForecastPodium,
  type GroupComparison,
  type ModelFact,
} from "@/lib/world-cup/tournament-recap";

const CARD = "liquid-glass-pill min-w-0 rounded-2xl p-4";
const CORRECT = "text-emerald-700 dark:text-emerald-400";

const PODIUM_ROWS: Array<{ key: keyof WorldCupPodium; label: string }> = [
  { key: "champion", label: "Champion" },
  { key: "runnerUp", label: "Runner-up" },
  { key: "thirdPlace", label: "Third place" },
];

function Team({ name, correct = false }: { name: string; correct?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <NationalTeamFlag teamName={name} side="home" size="2xs" className="shrink-0" />
      <span className={`min-w-0 break-words ${correct ? `font-semibold ${CORRECT}` : ""}`}>
        {name}
        {correct ? (
          <>
            <span aria-hidden> ✓</span>
            <span className="sr-only"> (forecast correctly)</span>
          </>
        ) : null}
      </span>
    </span>
  );
}

function PodiumTable({ actual }: { actual: WorldCupPodium }) {
  const forecast = getForecastPodium();
  return (
    <div className={CARD}>
      <h3 className="type-label mb-3">Top three</h3>
      <table className="w-full table-fixed text-left text-sm text-foreground">
        <thead className="type-meta">
          <tr>
            <th className="w-1/4 pb-2 font-medium">Place</th>
            <th className="pb-2 font-medium">Our forecast</th>
            <th className="pb-2 font-medium">What happened</th>
          </tr>
        </thead>
        <tbody>
          {PODIUM_ROWS.map(({ key, label }) => (
            <tr key={key} className="border-t border-slate-500/15">
              <th scope="row" className="py-2.5 pr-2 font-normal text-muted">
                {label}
              </th>
              <td className="py-2.5 pr-2">
                <Team name={forecast[key]} />
              </td>
              <td className="py-2.5">
                <Team name={actual[key]} correct={forecast[key] === actual[key]} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Titled list of "x of y" results with a bar for each. */
export function ForecastHitList({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ label: string; correct: number; places: number }>;
}) {
  return (
    <div className={CARD}>
      <h3 className="type-label mb-3">{title}</h3>
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.label}>
            <div className="flex items-baseline justify-between gap-3 text-sm text-foreground">
              <span>{r.label}</span>
              <span className="font-semibold tabular-nums">
                {r.correct} of {r.places}
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-500/15" aria-hidden>
              <div
                className="h-full rounded-full bg-emerald-500"
                style={{ width: `${(r.correct / r.places) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function GroupForecastCard({ group }: { group: GroupComparison }) {
  return (
    <div className={CARD}>
      <h4 className="type-label mb-2">Group {group.groupCode}</h4>
      <table className="w-full table-fixed text-left text-xs text-foreground">
        <thead className="type-meta">
          <tr>
            <th className="w-6 pb-1 font-medium">#</th>
            <th className="pb-1 font-medium">Our forecast</th>
            <th className="pb-1 font-medium">What happened</th>
          </tr>
        </thead>
        <tbody>
          {group.rows.map((row) => (
            <tr key={row.position} className="border-t border-slate-500/15">
              <td className="py-1.5 tabular-nums text-muted">{row.position}</td>
              <td className="py-1.5 pr-2">
                <Team name={row.predicted} />
              </td>
              <td className="py-1.5">
                <Team name={row.actual} correct={row.correct} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ForecastComparison({
  podium,
  groups,
}: {
  podium: WorldCupPodium;
  groups: GroupComparison[];
}) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <PodiumTable actual={podium} />
        <ForecastHitList
          title="Teams we had in each round"
          rows={compareRounds().map((r) => ({ ...r, correct: r.correct.length }))}
        />
      </div>

      <div>
        <h3 className="type-label mb-3">The bracket</h3>
        <TournamentBracketTabs
          actual={buildActualBracketMatches()}
          forecast={buildOriginalForecastBracket()}
        />
      </div>

      <div>
        <h3 className="type-label mb-3">Group finishing order</h3>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => (
            <GroupForecastCard key={g.groupCode} group={g} />
          ))}
        </div>
      </div>

      <p className="type-meta max-w-3xl">
        Our group predictions were saved on 4 June 2026, a week before the first match. We did not
        save the full knockout bracket at the time, so we rebuilt it from those predictions with the
        model as it was on 5 June.
      </p>
    </div>
  );
}

export function ModelFactsGrid({ facts }: { facts: ModelFact[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {facts.map((fact) => (
        <li key={fact.key} className={CARD}>
          <p className="text-3xl font-extrabold tabular-nums tracking-tight text-indigo-600 dark:text-cyan-400">
            {fact.value}
          </p>
          <h3 className="type-label mt-2">{fact.title}</h3>
          <p className="type-body-muted mt-1">{fact.detail}</p>
        </li>
      ))}
    </ul>
  );
}
