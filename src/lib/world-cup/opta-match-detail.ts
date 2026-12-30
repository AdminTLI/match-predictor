import type { LiveTimelineKind } from "@/lib/glpm/live-scores/event-types";
import type { LiveScoreSide, LiveScoreTimelineEvent } from "@/lib/glpm/live-scores/types";
import type { ParsedOptaFixture } from "@/lib/world-cup/opta-player-stats-parser";

/** Team totals every saved Opta fixture has. Percentages are 0-100. */
export type TournamentTeamStats = {
  xg: number | null;
  shots: number | null;
  shotsOnTarget: number | null;
  corners: number | null;
  passes: number | null;
  passAccuracyPct: number | null;
  tackles: number | null;
  offsides: number | null;
  fouls: number | null;
  yellowCards: number;
  redCards: number;
};

/** What the finished-match view shows for a tournament game, in the order Opta lists the teams. */
export type TournamentMatchDetail = {
  homeTeamApiId: number | null;
  awayTeamApiId: number | null;
  venue: string | null;
  attendance: string | null;
  referee: string | null;
  wentToExtraTime: boolean;
  timeline: LiveScoreTimelineEvent[];
  home: TournamentTeamStats;
  away: TournamentTeamStats;
};

/** Icons rather than titles, because some pages were saved in another language. */
const KIND_BY_ICON: Record<string, LiveTimelineKind> = {
  Goal: "goal",
  PenGoal: "penalty",
  Own: "own_goal",
  PenMiss: "missed_penalty",
  Yellow: "yellow_card",
  Double: "yellow_red_card",
  Red: "red_card",
  Substitution: "substitution",
};

/** Extra time ends at 120, so a later penalty is a shootout kick ("120+2" is still extra time). */
const LAST_MINUTE_OF_PLAY = 120;
const SHOOTOUT_KIND: Partial<Record<LiveTimelineKind, LiveTimelineKind>> = {
  penalty: "pen_shootout_goal",
  missed_penalty: "pen_shootout_miss",
};

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&#39;": "'",
  "&apos;": "'",
  "&quot;": '"',
  "&nbsp;": " ",
};

function toText(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:amp|#39|apos|quot|nbsp);/g, (e) => ENTITIES[e]!)
    .replace(/[\u200e\u200f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function longestBlock(html: string, side: "Home" | "Away"): string {
  // The page repeats the list markup, and the first copy can be empty.
  const pattern = new RegExp(
    `<ul class="[^"]*\\bOpta-Events\\b[^"]*\\bOpta-${side}\\b[^"]*">([\\s\\S]*?)</ul>`,
    "gi"
  );
  return [...html.matchAll(pattern)]
    .map((m) => m[1]!)
    .reduce((longest, b) => (b.length > longest.length ? b : longest), "");
}

function parseEvent(item: string, side: LiveScoreSide, id: number): LiveScoreTimelineEvent | null {
  const iconKind = KIND_BY_ICON[item.match(/Opta-Icon Opta-Icon(\w+)/)?.[1] ?? ""];
  const clock = toText(item.match(/Opta-Event-Min">([\s\S]*?)<\/span>/)?.[1] ?? "");
  const [, minute, extra] = clock.match(/^(\d+)(?:\s*\+\s*(\d+))?/) ?? [];
  if (!iconKind || !minute) return null;
  const inShootout = Number(minute) > LAST_MINUTE_OF_PLAY;
  const kind = (inShootout && SHOOTOUT_KIND[iconKind]) || iconKind;

  const people = [...item.matchAll(/<p(?: class="([^"]*)")?>([\s\S]*?)<\/p>/g)]
    .filter((m) => !m[1]?.includes("Opta-Icon") && !m[1]?.includes("Opta-Event-Reason"))
    .map((m) => ({ html: m[2]!, isAssist: Boolean(m[1]?.includes("Opta-assist")) }));
  const nameOf = (p: { html: string } | undefined) => (p ? toText(p.html) || null : null);

  let playerName: string | null;
  let relatedPlayerName: string | null;
  if (kind === "substitution") {
    playerName = nameOf(people.find((p) => p.html.includes("Opta-IconOn")));
    relatedPlayerName = nameOf(people.find((p) => p.html.includes("Opta-IconOff")));
  } else {
    playerName = nameOf(people.find((p) => !p.isAssist));
    relatedPlayerName =
      nameOf(people.find((p) => p.isAssist))?.replace(/^[^:]*:\s*/, "") ?? null;
  }

  return {
    id,
    kind,
    side,
    minute: Number(minute),
    extraMinute: extra ? Number(extra) : null,
    clockLabel: inShootout ? "Pens" : extra ? `${minute}+${extra}'` : `${minute}'`,
    playerName,
    relatedPlayerName,
    info: null,
  };
}

/** Goals, cards, substitutions and missed penalties from a saved Opta match page. */
export function parseOptaTimeline(html: string): LiveScoreTimelineEvent[] {
  const events: LiveScoreTimelineEvent[] = [];
  for (const side of ["Home", "Away"] as const) {
    for (const [item] of longestBlock(html, side).matchAll(/<li[\s\S]*?<\/li>/g)) {
      const event = parseEvent(item, side === "Home" ? "home" : "away", events.length + 1);
      if (event) events.push(event);
    }
  }
  return events.sort(
    (a, b) => a.minute - b.minute || (a.extraMinute ?? 0) - (b.extraMinute ?? 0) || a.id - b.id
  );
}

function matchFact(html: string, label: string): string | null {
  const value = html.match(new RegExp(`<dt>${label}</dt>\\s*<dd>([\\s\\S]*?)</dd>`, "i"))?.[1];
  return value ? toText(value) || null : null;
}

export function buildTournamentMatchDetail(
  parsed: ParsedOptaFixture,
  matchPageHtml: string
): TournamentMatchDetail {
  const timeline = parseOptaTimeline(matchPageHtml);

  const teamStats = (side: LiveScoreSide): TournamentTeamStats => {
    const sum = (key: string): number | null => {
      const values = parsed.players
        .filter((p) => p.side === side && p.stats[key] != null)
        .map((p) => Number(p.stats[key]))
        .filter(Number.isFinite);
      return values.length ? values.reduce((a, b) => a + b, 0) : null;
    };
    const cards = (...kinds: LiveTimelineKind[]) =>
      timeline.filter((e) => e.side === side && kinds.includes(e.kind)).length;
    const passes = sum("passes");
    const accurate = sum("accuratePass");
    const xg = sum("expectedGoals");
    return {
      xg: xg == null ? null : Math.round(xg * 100) / 100,
      shots: sum("shots"),
      shotsOnTarget: sum("shots_on_target"),
      corners: sum("corners_won"),
      passes,
      passAccuracyPct: passes && accurate != null ? Math.round((accurate / passes) * 100) : null,
      tackles: sum("tackles"),
      offsides: sum("offsides"),
      fouls: sum("fouls_conceded"),
      yellowCards: cards("yellow_card", "yellow_red_card"),
      redCards: cards("red_card", "yellow_red_card"),
    };
  };

  return {
    homeTeamApiId: parsed.homeTeamApiId ?? null,
    awayTeamApiId: parsed.awayTeamApiId ?? null,
    venue: matchFact(matchPageHtml, "Venue"),
    attendance: matchFact(matchPageHtml, "Attendance"),
    referee: matchFact(matchPageHtml, "Referee"),
    wentToExtraTime:
      parsed.players.some((p) => (p.minutes ?? 0) > 90) || timeline.some((e) => e.minute > 90),
    timeline,
    home: teamStats("home"),
    away: teamStats("away"),
  };
}
