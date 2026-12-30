import forecast from "../../../data/nations-league-2026/finals-forecast.json";
import { NationalTeamFlag } from "@/components/world-cup/NationalTeamFlag";

export type NlFinalsFixture = {
  id: string;
  homeName: string;
  awayName: string;
  homeGoals: number | null;
  awayGoals: number | null;
};

const GAMES = [
  { id: "nl-finals-sf1", label: "Semi-final 1", when: "9 or 10 June" },
  { id: "nl-finals-sf2", label: "Semi-final 2", when: "9 or 10 June" },
  { id: "nl-finals-f", label: "Final", when: "13 June" },
  { id: "nl-finals-3p", label: "Third-place match", when: "13 June" },
] as const;

function PredictedTeam({ name, isPick }: { name: string; isPick: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 ${
        isPick ? "font-semibold text-foreground" : "text-muted"
      }`}
    >
      <NationalTeamFlag teamName={name} side="home" size="2xs" className="shrink-0" />
      {name}
    </span>
  );
}

/** Finals fixtures next to the picks we locked before the quarter-finals. */
export function NlFinalsSection({ fixtures }: { fixtures: NlFinalsFixture[] }) {
  const byId = new Map(fixtures.map((f) => [f.id, f]));

  return (
    <section className="mb-10">
      <h2 className="type-section-title mb-3">Finals, June 2027</h2>
      <div className="hidden grid-cols-2 gap-8 border-b border-glass-border pb-2 md:grid">
        <h3 className="type-label">Fixtures</h3>
        <h3 className="type-label">Our prediction</h3>
      </div>
      <ul className="divide-y divide-slate-500/15 text-sm">
        {GAMES.map(({ id, label, when }) => {
          const fixture = byId.get(id);
          const pick = forecast.games[id];
          const hasScore = fixture?.homeGoals != null && fixture.awayGoals != null;
          return (
            <li key={id} className="grid gap-2 py-3 md:grid-cols-2 md:items-center md:gap-8">
              <div className="min-w-0">
                <p className="font-medium text-foreground">
                  {fixture
                    ? `${fixture.homeName} ${
                        hasScore ? `${fixture.homeGoals} - ${fixture.awayGoals}` : "v"
                      } ${fixture.awayName}`
                    : "Teams to be decided"}
                </p>
                <p className="text-xs text-muted">
                  {label}, {when}
                </p>
              </div>
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-xs text-muted md:hidden">Our prediction:</span>
                  <PredictedTeam name={pick.home} isPick={pick.pick === pick.home} />
                  <span className="text-muted">v</span>
                  <PredictedTeam name={pick.away} isPick={pick.pick === pick.away} />
                </span>
                <span className="tabular-nums text-foreground">
                  {pick.pick} to win, {Math.round(pick.chance * 100)}%
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
