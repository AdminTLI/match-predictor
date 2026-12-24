/**
 * Ensure all GK players referenced in glpm_match_player_stats exist in glpm_players.
 * Safe to run before goalkeeper training after GK stat backfill.
 */
import fs from "node:fs";
import path from "node:path";
import { tryCreateServiceClient } from "../src/lib/supabase";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    const [key, ...rest] = t.split("=");
    const val = rest.join("=").trim().replace(/^["']|["']$/g, "");
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

async function main() {
  loadEnvLocal();
  const seasonArg = process.argv.slice(2).find((a) => !a.startsWith("-"));
  if (!seasonArg) {
    console.error("Usage: npx tsx scripts/glpm-sportmonks-ensure-gk-players.ts <seasonId>");
    process.exit(1);
  }
  const seasonId = Number(seasonArg);

  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

  const { data: matches } = await supabase
    .from("glpm_matches")
    .select("sm_id")
    .eq("season_id", seasonId);
  const matchIds = (matches ?? []).map((m) => m.sm_id);
  if (!matchIds.length) {
    console.log("No matches for season.");
    return;
  }

  const { data: gkStats } = await supabase
    .from("glpm_match_player_stats")
    .select("player_sm_id, team_sm_id")
    .eq("is_goalkeeper", true)
    .in("match_sm_id", matchIds.slice(0, 500));

  const unique = new Map<number, number>();
  for (const row of gkStats ?? []) {
    unique.set(row.player_sm_id, row.team_sm_id);
  }

  if (!unique.size) {
    console.log("No GK player stats found.");
    return;
  }

  const ids = [...unique.keys()];
  const existing = new Set<number>();
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const { data, error } = await supabase
      .from("glpm_players")
      .select("sm_id")
      .in("sm_id", chunk);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) existing.add(row.sm_id);
  }
  const missing = ids.filter((id) => !existing.has(id));
  if (missing.length) {
    const players = missing.map((player_sm_id) => ({
      sm_id: player_sm_id,
      current_team_sm_id: unique.get(player_sm_id) ?? null,
      short_name: `Player ${player_sm_id}`,
      role_name: "Goalkeeper",
      synced_at: new Date().toISOString(),
    }));
    const { error } = await supabase.from("glpm_players").insert(players);
    if (error) throw new Error(error.message);
  }
  console.log(
    `Goalkeeper players: ${existing.size} already named, ${missing.length} placeholder(s) inserted.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
