import fs from "fs";
import path from "path";
import { createSportmonksClient } from "../src/lib/sportmonks/client";
import { PLAN_LIVESCORE_INCLUDE } from "../src/lib/glpm/live-scores/constants";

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
  const sm = createSportmonksClient();
  const fixtures = await sm.getInplayLivescores({ include: PLAN_LIVESCORE_INCLUDE });
  const sample = fixtures.slice(0, 8).map((f) => {
    const stats = f.statistics ?? [];
    const types = [...new Set(stats.map((s) => Number(s.type_id)))].sort((a, b) => a - b);
    const xgFix = (f.xGFixture ?? []).filter((r) => Number(r.type_id) === 5304);
    const xgStat = stats.filter((s) => Number(s.type_id) === 5304);
    const periods =
      ((f as { periods?: Array<{ minutes?: number; time_added?: number; ticking?: boolean }> })
        .periods ?? []);
    return {
      id: f.id,
      name: f.name,
      state: f.state?.short_name ?? f.state?.name ?? f.state_id,
      xGFixtureRows: (f.xGFixture ?? []).length,
      xgFixture5304: xgFix.length,
      xgStat5304: xgStat.length,
      has5304inStats: types.includes(5304),
      periods: periods.map((p) => ({
        minutes: p.minutes,
        time_added: p.time_added,
        ticking: p.ticking,
      })),
    };
  });
  console.log(JSON.stringify({ count: fixtures.length, sample }, null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
