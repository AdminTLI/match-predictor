import { tryCreateServiceClient } from "../src/lib/supabase";
import { runGlpmCxPredict } from "../src/lib/glpm-cx/run-cx-predict";

async function main() {
  const client = tryCreateServiceClient();
  if (!client) throw new Error("no supabase");
  const seasonId = Number(process.argv[2] || 27965);
  const { data: teams, error } = await client
    .from("glpm_team_rating_vectors")
    .select("team_sm_id")
    .eq("season_id", seasonId)
    .limit(2);
  if (error) throw error;
  if (!teams || teams.length < 2) throw new Error(`need 2 teams for season ${seasonId}`);
  const home = teams[0]!.team_sm_id;
  const away = teams[1]!.team_sm_id;
  const result = await runGlpmCxPredict(client, {
    homeTeamSmId: home,
    awayTeamSmId: away,
    seasonId,
  });
  const json = JSON.stringify(result);
  const checks = [
    "xg",
    "form",
    "markets",
    "style",
    "attack",
    "defence",
    "btts",
    "over",
    "fair",
  ];
  console.log(
    JSON.stringify(
      {
        seasonId,
        home,
        away,
        topKeys: Object.keys(result as object).slice(0, 50),
        checks: Object.fromEntries(checks.map((k) => [k, json.toLowerCase().includes(k)])),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
