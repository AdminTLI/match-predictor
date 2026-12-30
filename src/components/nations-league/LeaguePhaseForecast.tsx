import {
  ForecastHitList,
  GroupForecastCard,
} from "@/components/world-cup/TournamentRecap";
import { leagueTierFromGroupCode } from "@/lib/nations-league/group-draw";
import { comparePlaces } from "@/lib/nations-league/league-phase-recap";
import type { GroupComparison } from "@/lib/world-cup/tournament-recap";

export function LeaguePhaseForecast({ groups }: { groups: GroupComparison[] }) {
  return (
    <div className="space-y-6">
      <ForecastHitList title="Places we called correctly" rows={comparePlaces(groups)} />
      {(["A", "B", "C", "D"] as const).map((tier) => (
        <div key={tier}>
          <h3 className="type-label mb-3">League {tier}</h3>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {groups
              .filter((g) => leagueTierFromGroupCode(g.groupCode) === tier)
              .map((g) => (
                <GroupForecastCard key={g.groupCode} group={g} />
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}
