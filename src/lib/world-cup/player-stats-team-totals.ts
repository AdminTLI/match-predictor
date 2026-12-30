import fs from "node:fs";
import type { OptaParsedMatch } from "@/lib/world-cup/opta-html-parser";
import {
  parseOptaPlayerStatsFixture,
  type ParsedOptaFixture,
} from "@/lib/world-cup/opta-player-stats-parser";
import { listWcPlayerStatsFixtures } from "@/lib/world-cup/wc-player-stats-dir";

const NORMAL_TIME_MINUTES = 90;
const DAY_MS = 86_400_000;

function sumStat(parsed: ParsedOptaFixture, side: "home" | "away", key: string): number | null {
  let total = 0;
  let seen = false;
  for (const p of parsed.players) {
    if (p.side !== side) continue;
    const value = Number(p.stats[key]);
    if (p.stats[key] == null || !Number.isFinite(value)) continue;
    total += value;
    seen = true;
  }
  return seen ? total : null;
}

type CardCount = { yellow: number; red: number };

/** Count cards from the match timeline, which includes extra time (the player tables do not). */
export function countTimelineCards(html: string, side: "Home" | "Away"): CardCount | null {
  // The page repeats the list markup, and the first copy can be empty.
  const blocks = [
    ...html.matchAll(
      new RegExp(`<ul class="[^"]*\\bOpta-Events\\b[^"]*\\bOpta-${side}\\b[^"]*">([\\s\\S]*?)</ul>`, "gi")
    ),
  ].map((m) => m[1]);
  if (!blocks.length) return null;
  const block = blocks.reduce((longest, b) => (b.length > longest.length ? b : longest));
  const icons = (name: string) => (block.match(new RegExp(`Opta-Icon${name}\\b`, "g")) ?? []).length;
  const secondYellows = icons("Double");
  return { yellow: icons("Yellow") + secondYellows, red: icons("Red") + secondYellows };
}

function round2(value: number | null): number | null {
  return value == null ? null : Math.round(value * 100) / 100;
}

/**
 * Fill team totals an article is missing from the Betting Showcase player tables.
 *
 * Opta's player xG covers extra time, but the counting stats stop at 90 minutes. Counts are
 * therefore left empty for matches that went longer instead of showing a partial number.
 */
export function fillMissingTeamTotals(
  match: OptaParsedMatch,
  players: ParsedOptaFixture,
  timelineHtml = ""
): OptaParsedMatch {
  if (match.homeXg != null && match.homeShots != null) return match;

  const swapped = players.homeTeamApiId !== match.homeTeamApiId;
  const homeSide = swapped ? "away" : "home";
  const awaySide = swapped ? "home" : "away";
  const wentLong = players.players.some((p) => (p.minutes ?? 0) > NORMAL_TIME_MINUTES);
  const count = (side: "home" | "away", key: string) =>
    wentLong ? null : sumStat(players, side, key);
  const cards = (side: "home" | "away"): CardCount =>
    countTimelineCards(timelineHtml, side === "home" ? "Home" : "Away") ?? {
      yellow: sumStat(players, side, "cards_yellow") ?? 0,
      red: sumStat(players, side, "cards_red") ?? 0,
    };
  const homeCards = cards(homeSide);
  const awayCards = cards(awaySide);

  return {
    ...match,
    homeXg: match.homeXg ?? round2(sumStat(players, homeSide, "expectedGoals")),
    awayXg: match.awayXg ?? round2(sumStat(players, awaySide, "expectedGoals")),
    homeShots: match.homeShots ?? count(homeSide, "shots"),
    awayShots: match.awayShots ?? count(awaySide, "shots"),
    homeShotsOnTarget: match.homeShotsOnTarget ?? count(homeSide, "shots_on_target"),
    awayShotsOnTarget: match.awayShotsOnTarget ?? count(awaySide, "shots_on_target"),
    homeCorners: match.homeCorners ?? count(homeSide, "corners_won"),
    awayCorners: match.awayCorners ?? count(awaySide, "corners_won"),
    homeFoulsConceded: match.homeFoulsConceded ?? count(homeSide, "fouls_conceded"),
    awayFoulsConceded: match.awayFoulsConceded ?? count(awaySide, "fouls_conceded"),
    narrativeFeatures: match.widgetStats
      ? match.narrativeFeatures
      : {
          ...match.narrativeFeatures,
          yellowCardsHome: homeCards.yellow,
          yellowCardsAway: awayCards.yellow,
          redCardsHome: homeCards.red,
          redCardsAway: awayCards.red,
        },
  };
}

/** Locate the saved player tables for an article and use them to fill missing team totals. */
export function fillTeamTotalsFromSavedPlayerStats(match: OptaParsedMatch): OptaParsedMatch {
  if (match.homeXg != null && match.homeShots != null) return match;
  if (!match.matchDate || !match.homeTeamApiId || !match.awayTeamApiId) return match;
  const matchTime = Date.parse(match.matchDate);

  for (const files of listWcPlayerStatsFixtures()) {
    if (!files.matchDate || Math.abs(Date.parse(files.matchDate) - matchTime) > DAY_MS) continue;
    const players = parseOptaPlayerStatsFixture(files);
    const ids = [players.homeTeamApiId, players.awayTeamApiId];
    if (ids.includes(match.homeTeamApiId) && ids.includes(match.awayTeamApiId)) {
      const timelineHtml = files.matchSummary ? fs.readFileSync(files.matchSummary, "utf8") : "";
      return fillMissingTeamTotals(match, players, timelineHtml);
    }
  }
  return match;
}
