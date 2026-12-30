/**
 * Store the quarter-final to final results and their saved Opta stats, then rebuild player form.
 * Safe to run again: rows are upserted and ingested matches are skipped.
 *
 * Usage: npx tsx --env-file=.env.local scripts/wc-conclude-tournament.ts [--dry-run]
 */
import { tryCreateServiceClient } from "../src/lib/supabase";
import { buildFinalRoundsHubMatchRows } from "../src/lib/world-cup/final-rounds-hub-fixtures";
import {
  ingestOptaPlayerStatsFixture,
  recomputeWcTournamentForm,
} from "../src/lib/world-cup/ingest-opta-player-stats";
import { ingestOptaMatchFile } from "../src/lib/world-cup/ingest-opta-match";
import { parseOptaMatchFromFile } from "../src/lib/world-cup/opta-html-parser";
import { buildQfHubMatchRows } from "../src/lib/world-cup/qf-hub-fixtures";
import { listWcOptaResultHtmlFiles } from "../src/lib/world-cup/wc-opta-results-dir";
import { listWcPlayerStatsFixtures } from "../src/lib/world-cup/wc-player-stats-dir";

const FIRST_DATE = "2026-07-09";
const dryRun = process.argv.includes("--dry-run");

async function main() {
  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

  const { data: teams, error } = await supabase.from("teams").select("id, name");
  if (error) throw new Error(error.message);
  // France and Switzerland are stored twice; match rows use the FBref id, not the short API id.
  const isApiId = (id: string) => /^\d{1,5}$/.test(id);
  const teamNames = new Map(
    (teams ?? [])
      .map((t): [string, string] => [String(t.id), String(t.name)])
      .sort(([a], [b]) => Number(isApiId(a)) - Number(isApiId(b)))
  );

  const rows = [...buildQfHubMatchRows(teamNames), ...buildFinalRoundsHubMatchRows(teamNames)];
  for (const m of rows) {
    if (!m.home_team_id || !m.away_team_id || m.home_goals == null || m.away_goals == null) {
      throw new Error(`${m.id} is missing a team or score`);
    }
    console.log(`${m.id} ${m.round} ${m.home_team_name} ${m.home_goals}-${m.away_goals} ${m.away_team_name}`);
    if (dryRun) continue;
    const { error: upsertErr } = await supabase.from("matches").upsert(
      {
        id: m.id,
        date: m.date,
        time: m.time,
        competition: m.competition,
        round: m.round,
        group_code: null,
        status: m.status,
        home_team_id: m.home_team_id,
        away_team_id: m.away_team_id,
        home_goals: m.home_goals,
        away_goals: m.away_goals,
        venue: m.venue,
        venue_city: m.venue_city,
        venue_altitude_meters: m.venue_altitude_meters ?? null,
      },
      { onConflict: "id" }
    );
    if (upsertErr) throw new Error(`${m.id}: ${upsertErr.message}`);
  }

  const articles = listWcOptaResultHtmlFiles().filter(
    (file) => (parseOptaMatchFromFile(file).matchDate ?? "") >= FIRST_DATE
  );
  const fixtures = listWcPlayerStatsFixtures().filter((fx) => (fx.matchDate ?? "") >= FIRST_DATE);
  console.log(`${articles.length} articles, ${fixtures.length} player-stats fixtures`);
  if (dryRun) return;

  for (const file of articles) {
    const r = await ingestOptaMatchFile(supabase, file, { skipIfIngested: true });
    console.log(`article ${r.matchId} ${r.skipped ? "already ingested" : "ingested"}`);
  }
  for (const fx of fixtures) {
    const r = await ingestOptaPlayerStatsFixture(supabase, fx, { skipIfIngested: true });
    console.log(`players ${r.matchId} ${r.parsed.players.length} ${r.parsed.warnings.join("; ")}`);
  }

  const form = await recomputeWcTournamentForm(supabase);
  console.log(`Form: ${form.players} players across ${form.teams} teams`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
