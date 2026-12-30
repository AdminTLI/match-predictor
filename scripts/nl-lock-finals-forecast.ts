/**
 * Predict the June 2027 Nations League finals from today's model and lock the picks.
 *
 * Writes data/nations-league-2026/finals-forecast.json once. It refuses to overwrite an existing
 * file, so the page keeps showing the original picks until the tournament is over.
 *
 *   npx tsx --env-file=.env.local scripts/nl-lock-finals-forecast.ts
 */
import fs from "node:fs";
import path from "node:path";
import { NL_COMPETITION_LABEL } from "../src/lib/nations-league/group-draw";
import { runNlHubMainPredict } from "../src/lib/nations-league/hub-main-predict";
import {
  singleMatchWinChance,
  twoLegWinChance,
  type MatchRates,
} from "../src/lib/nations-league/knockout-odds";
import { tryCreateServiceClient } from "../src/lib/supabase";
import type { WcMatchRow } from "../src/lib/world-cup/standings";

const OUT = path.join(process.cwd(), "data/nations-league-2026/finals-forecast.json");
const FINALS_DATE = "2027-06-10";
const PARALLEL = 6;

type Team = { id: string; name: string };

async function main() {
  if (fs.existsSync(OUT)) {
    console.log(`Already locked: ${OUT}. Nothing was changed.`);
    return;
  }
  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing Supabase service credentials.");

  const names = new Map<string, string>();
  const finished: WcMatchRow[] = [];
  const { data: teams, error: teamErr } = await supabase.from("teams").select("id, name").limit(1000);
  if (teamErr) throw teamErr;
  const { data: ties, error: tieErr } = await supabase
    .from("matches")
    .select("*")
    .like("id", "nl-qf-%")
    .order("id");
  if (tieErr) throw tieErr;
  for (const t of teams ?? []) names.set(String(t.id), t.name);
  const tieIds = [...new Set(ties!.flatMap((m) => [m.home_team_id, m.away_team_id]))].map(String);
  const { data: tieTeams, error: ttErr } = await supabase
    .from("teams")
    .select("id, name")
    .in("id", tieIds);
  if (ttErr) throw ttErr;
  for (const t of tieTeams ?? []) names.set(String(t.id), t.name);
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("matches")
      .select("*")
      .ilike("competition", "%Nations League%")
      .eq("status", "finished")
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    for (const m of data ?? []) {
      finished.push({
        ...m,
        home_team_name: names.get(String(m.home_team_id)),
        away_team_name: names.get(String(m.away_team_id)),
      } as WcMatchRow);
    }
    if ((data ?? []).length < 1000) break;
  }

  const { data: preds, error: predErr } = await supabase
    .from("nations_league_predictions")
    .select("*")
    .like("match_id", "nl-qf-%");
  if (predErr) throw predErr;
  const predById = new Map((preds ?? []).map((p) => [String(p.match_id), p]));

  const toRates = (snapshot: Record<string, unknown>): MatchRates => ({
    homeXg: Number(snapshot.lambda),
    awayXg: Number(snapshot.mu),
    fifaGap: Number(snapshot.delta_fifa) || 0,
    temperature: Number(snapshot.one_x_two_temperature) || 1,
    grid: {
      goalOverdispersionK: Number(snapshot.goal_overdispersion_k) || 0,
      redCardMatchBaseProb: Number(snapshot.red_card_match_base_prob) || 0,
      redCardAttackPenalty: Number(snapshot.red_card_attack_penalty) || undefined,
      redCardOpponentBoost: Number(snapshot.red_card_opponent_boost) || undefined,
    },
  });

  // Quarter-finals: chance to go through, from the same leg predictions the page shows.
  const throughChance = new Map<string, number>();
  const tieTeamsByCode = new Map<string, [Team, Team]>();
  const quarterFinals = [];
  for (const code of ["qf1", "qf2", "qf3", "qf4"]) {
    const leg1 = ties!.find((m) => m.id === `nl-qf-${code}-leg1`)!;
    const p1 = predById.get(`nl-qf-${code}-leg1`);
    const p2 = predById.get(`nl-qf-${code}-leg2`);
    if (!p1 || !p2) throw new Error(`Missing leg predictions for ${code}`);
    const a = { id: String(leg1.home_team_id), name: names.get(String(leg1.home_team_id))! };
    const b = { id: String(leg1.away_team_id), name: names.get(String(leg1.away_team_id))! };
    const pA = twoLegWinChance(toRates(p1.snapshot), toRates(p2.snapshot));
    throughChance.set(a.name, pA);
    throughChance.set(b.name, 1 - pA);
    tieTeamsByCode.set(code, [a, b]);
    quarterFinals.push({
      teams: [a.name, b.name],
      pick: pA >= 0.5 ? a.name : b.name,
      chance: Number(Math.max(pA, 1 - pA).toFixed(4)),
    });
  }

  const semiA = [...tieTeamsByCode.get("qf2")!, ...tieTeamsByCode.get("qf4")!];
  const semiB = [...tieTeamsByCode.get("qf1")!, ...tieTeamsByCode.get("qf3")!];
  const pairs: Array<[Team, Team]> = [];
  for (const side of [semiA, semiB]) {
    for (const x of side.slice(0, 2)) for (const y of side.slice(2)) pairs.push([x, y]);
  }
  for (const x of semiA) for (const y of semiB) pairs.push([x, y]);

  // Neutral-ground rates: price each pairing both ways round, take home advantage out, average.
  const neutral = new Map<string, MatchRates>();
  const jobs = pairs.flatMap(([x, y]) => [
    [x, y],
    [y, x],
  ]) as Array<[Team, Team]>;
  const priced = new Map<string, { rates: MatchRates; homeAdvantage: number }>();
  let homeAdvantage = 1;
  let modelVersion = "";
  const work = [...jobs];
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let job = work.shift(); job; job = work.shift()) {
        const [h, a] = job;
        const row = await runNlHubMainPredict(
          {
            id: `finals-${h.id}-${a.id}`,
            date: FINALS_DATE,
            status: "scheduled",
            competition: NL_COMPETITION_LABEL,
            home_team_id: h.id,
            away_team_id: a.id,
            home_team_name: h.name,
            away_team_name: a.name,
            home_goals: null,
            away_goals: null,
            group_code: null,
          } as unknown as WcMatchRow,
          { finishedMatches: finished }
        );
        if (!row) throw new Error(`No prediction for ${h.name} v ${a.name}`);
        homeAdvantage = Number(row.snapshot.home_advantage);
        modelVersion = row.model_version;
        priced.set(`${h.name}|${a.name}`, { rates: toRates(row.snapshot), homeAdvantage });
      }
    })
  );
  for (const [x, y] of pairs) {
    const f = priced.get(`${x.name}|${y.name}`)!.rates;
    const r = priced.get(`${y.name}|${x.name}`)!.rates;
    neutral.set(`${x.name}|${y.name}`, {
      ...f,
      homeXg: (f.homeXg / homeAdvantage + r.awayXg) / 2,
      awayXg: (f.awayXg + r.homeXg / homeAdvantage) / 2,
    });
  }

  const winChance = (x: string, y: string, host: string, extraTime: boolean): number => {
    const direct = neutral.get(`${x}|${y}`);
    if (!direct) return 1 - winChance(y, x, host, extraTime);
    return singleMatchWinChance(
      {
        ...direct,
        homeXg: direct.homeXg * (host === x ? homeAdvantage : 1),
        awayXg: direct.awayXg * (host === y ? homeAdvantage : 1),
      },
      { extraTime }
    );
  };

  // UEFA, 7 December 2026: England host if they beat Norway, otherwise the Spain v France winner.
  const hostFor = (qf2: string, qf1: string) => (qf2 === "England" ? "England" : qf1);

  const title = new Map<string, number>();
  const pairNames = (code: string) => tieTeamsByCode.get(code)!.map((t) => t.name);
  for (const w1 of pairNames("qf1"))
    for (const w2 of pairNames("qf2"))
      for (const w3 of pairNames("qf3"))
        for (const w4 of pairNames("qf4")) {
          const p = [w1, w2, w3, w4].reduce((acc, t) => acc * throughChance.get(t)!, 1);
          const host = hostFor(w2, w1);
          const s1 = winChance(w2, w4, host, true);
          const s2 = winChance(w1, w3, host, true);
          for (const [fa, pa] of [[w2, s1], [w4, 1 - s1]] as const)
            for (const [fb, pb] of [[w1, s2], [w3, 1 - s2]] as const) {
              const win = winChance(fa, fb, host, true);
              title.set(fa, (title.get(fa) ?? 0) + p * pa * pb * win);
              title.set(fb, (title.get(fb) ?? 0) + p * pa * pb * (1 - win));
            }
        }

  const [q1, q2, q3, q4] = quarterFinals.map((q) => q.pick);
  const host = hostFor(q2!, q1!);
  const game = (x: string, y: string, extraTime: boolean) => {
    const p = winChance(x, y, host, extraTime);
    return { home: x, away: y, pick: p >= 0.5 ? x : y, chance: Number(Math.max(p, 1 - p).toFixed(4)) };
  };
  const loser = (g: { home: string; away: string; pick: string }) =>
    g.pick === g.home ? g.away : g.home;
  const sf1 = game(q2!, q4!, true);
  const sf2 = game(q1!, q3!, true);
  const final = game(sf1.pick, sf2.pick, true);
  const third = game(loser(sf1), loser(sf2), false);

  const titleChances = [...title]
    .sort((a, b) => b[1] - a[1])
    .map(([team, chance]) => ({ team, chance: Number(chance.toFixed(4)) }));
  const total = titleChances.reduce((s, t) => s + t.chance, 0);
  if (Math.abs(total - 1) > 0.002) throw new Error(`Title chances add up to ${total}`);

  const forecast = {
    lockedAt: new Date().toISOString(),
    modelVersion,
    host,
    note: "Locked before the March 2027 quarter-finals. Do not regenerate until the tournament is over. Each chance is for winning that game, including extra time or penalties, if those two teams meet.",
    quarterFinals,
    games: {
      "nl-finals-sf1": sf1,
      "nl-finals-sf2": sf2,
      "nl-finals-f": final,
      "nl-finals-3p": third,
    },
    titleChances,
  };
  fs.writeFileSync(OUT, `${JSON.stringify(forecast, null, 1)}\n`, { flag: "wx" });
  console.log(JSON.stringify(forecast, null, 1));
  for (const [k, v] of neutral) console.log(k, v.homeXg.toFixed(2), v.awayXg.toFixed(2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
