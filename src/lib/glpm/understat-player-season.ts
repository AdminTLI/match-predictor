import { SM_SEASON_2025_26, SM_SEASON_2026_27 } from "@/lib/sportmonks/constants";
import { normalizeTeamName, normalizeText } from "@/lib/soccerdata/normalize";

import epl2526 from "../../../data/understat/epl-2025-26/players.json";
import pl2526 from "../../../data/understat/pl-2025-26/players.json";
import serieA2526 from "../../../data/understat/serie-a-2025-26/players.json";
import bundesliga2526 from "../../../data/understat/bundesliga-2025-26/players.json";
import epl2627 from "../../../data/understat/epl-2026-27/players.json";
import serieA2627 from "../../../data/understat/serie-a-2026-27/players.json";
import bundesliga2627 from "../../../data/understat/bundesliga-2026-27/players.json";

type UnderstatPlayerRaw = {
  player_name?: string;
  team?: string;
  games?: string | number;
  time?: string | number;
  goals?: string | number;
  assists?: string | number;
  xG?: string | number;
  xA?: string | number;
  shots?: string | number;
  key_passes?: string | number;
};

export type UnderstatPlayerSeasonRow = {
  playerName: string;
  teamName: string;
  apps: number | null;
  minutes: number | null;
  goals: number | null;
  assists: number | null;
  xg: number | null;
  xa: number | null;
  shots: number | null;
  keyPasses: number | null;
};

const UNDERSTAT_PLAYERS_BY_SEASON: Record<number, UnderstatPlayerRaw[]> = {
  [SM_SEASON_2025_26.PREMIER_LEAGUE]: (epl2526.length ? epl2526 : pl2526) as UnderstatPlayerRaw[],
  [SM_SEASON_2025_26.SERIE_A]: serieA2526 as UnderstatPlayerRaw[],
  [SM_SEASON_2025_26.BUNDESLIGA]: bundesliga2526 as UnderstatPlayerRaw[],
  [SM_SEASON_2026_27.PREMIER_LEAGUE]: epl2627 as UnderstatPlayerRaw[],
  [SM_SEASON_2026_27.SERIE_A]: serieA2627 as UnderstatPlayerRaw[],
  [SM_SEASON_2026_27.BUNDESLIGA]: bundesliga2627 as UnderstatPlayerRaw[],
};

function num(value: string | number | undefined): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function loadUnderstatPlayerSeasonRows(
  seasonId: number,
  teamName: string
): UnderstatPlayerSeasonRow[] {
  const raw = UNDERSTAT_PLAYERS_BY_SEASON[seasonId];
  if (!raw?.length) return [];
  const teamKey = normalizeTeamName(teamName);
  const out: UnderstatPlayerSeasonRow[] = [];
  for (const row of raw) {
    const clubs = String(row.team ?? "")
      .split(",")
      .map((part) => normalizeTeamName(part));
    if (!clubs.includes(teamKey) && normalizeTeamName(String(row.team ?? "")) !== teamKey) {
      continue;
    }
    const playerName = String(row.player_name ?? "").trim();
    if (!playerName) continue;
    out.push({
      playerName,
      teamName,
      apps: num(row.games),
      minutes: num(row.time),
      goals: num(row.goals),
      assists: num(row.assists),
      xg: num(row.xG),
      xa: num(row.xA),
      shots: num(row.shots),
      keyPasses: num(row.key_passes),
    });
  }
  return out;
}

export function understatPlayerKey(name: string): string {
  return normalizeText(name);
}
