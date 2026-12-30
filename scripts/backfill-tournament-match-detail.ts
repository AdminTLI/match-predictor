/**
 * Add the match timeline and team stats to finished World Cup and Nations League games that were
 * ingested before those were stored. Only adds the `detail` field, so it is safe to re-run.
 *
 *   npx tsx --env-file=.env.local scripts/backfill-tournament-match-detail.ts
 */
import { listNlPlayerStatsFixtures } from "../src/lib/nations-league/nl-player-stats-dir";
import { resolveNlMatchFromParsedTeams } from "../src/lib/nations-league/resolve-nl-match";
import { tryCreateServiceClient } from "../src/lib/supabase";
import { loadTournamentMatchDetail } from "../src/lib/world-cup/load-match-detail";
import { parseOptaPlayerStatsFixture } from "../src/lib/world-cup/opta-player-stats-parser";
import { resolveWcMatchFromParsedTeams } from "../src/lib/world-cup/resolve-wc-match";
import { listWcPlayerStatsFixtures } from "../src/lib/world-cup/wc-player-stats-dir";

const TOURNAMENTS = [
  {
    label: "World Cup",
    table: "world_cup_player_stats_ingests",
    fixtures: listWcPlayerStatsFixtures,
    resolve: resolveWcMatchFromParsedTeams,
  },
  {
    label: "Nations League",
    table: "nations_league_player_stats_ingests",
    fixtures: listNlPlayerStatsFixtures,
    resolve: resolveNlMatchFromParsedTeams,
  },
] as const;

async function main() {
  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing Supabase service credentials.");

  for (const { label, table, fixtures, resolve } of TOURNAMENTS) {
    const { data: rows, error } = await supabase.from(table).select("id, match_id, parsed_summary");
    if (error) throw error;
    let updated = 0;
    for (const files of fixtures()) {
      const name = `${files.homeName} v ${files.awayName}`;
      const parsed = parseOptaPlayerStatsFixture(files);
      const detail = loadTournamentMatchDetail(parsed, files.matchSummary);
      if (!detail || !parsed.homeTeamApiId || !parsed.awayTeamApiId) {
        console.log(`${label}: ${name} has no usable match page`);
        continue;
      }
      const match = await resolve(supabase, {
        homeTeamApiId: parsed.homeTeamApiId,
        awayTeamApiId: parsed.awayTeamApiId,
        matchDate: parsed.matchDate,
      });
      const sameTeams = (r: { parsed_summary: unknown }) => {
        const saved = r.parsed_summary as { homeTeamName?: string; awayTeamName?: string } | null;
        return (
          saved?.homeTeamName === parsed.homeTeamName && saved?.awayTeamName === parsed.awayTeamName
        );
      };
      const byName = (rows ?? []).filter(sameTeams);
      const row =
        (rows ?? []).find((r) => r.match_id === match?.matchId) ??
        (byName.length === 1 ? byName[0] : undefined);
      if (!row) {
        console.log(`${label}: ${name} was never ingested`);
        continue;
      }
      const { error: saveError } = await supabase
        .from(table)
        .update({ parsed_summary: { ...(row.parsed_summary as object), detail } })
        .eq("id", row.id);
      if (saveError) throw saveError;
      updated += 1;
    }
    console.log(`${label}: ${updated} of ${rows?.length ?? 0} games updated`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
