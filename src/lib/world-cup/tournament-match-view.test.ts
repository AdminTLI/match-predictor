import { describe, expect, it } from "vitest";
import {
  buildTournamentMatchDetail,
  parseOptaTimeline,
} from "@/lib/world-cup/opta-match-detail";
import type { ParsedOptaFixture } from "@/lib/world-cup/opta-player-stats-parser";
import { resolveApiTeamId } from "@/lib/world-cup/resolve-api-team-id";
import { buildTournamentMatchView } from "@/lib/world-cup/tournament-match-view";

const event = (icon: string, minute: string, people: string) =>
  `<li class="Opta-MatchEvent"><p class="Opta-Icon Opta-Icon${icon}"></p><h3><span class="Opta-Event-Min">${minute}\u200e<abbr title="Minute">'</abbr></span></h3>${people}</li>`;

const page = (home: string, away: string) => `
  <dl><dt>Venue</dt><dd>Test Park</dd></dl><dl><dt>Referee</dt><dd>A. Ref</dd></dl>
  <ul class="Opta-Events Opta-Home"></ul><ul class="Opta-Events Opta-Away"></ul>
  <ul class="Opta-Events Opta-Home">${home}</ul><ul class="Opta-Events Opta-Away">${away}</ul>`;

const HTML = page(
  event("Goal", "10", `<p>L. Messi</p><p class="Opta-soft Opta-assist">Assist: J. Alvarez</p>`) +
    event(
      "Substitution",
      "90+2",
      `<p>Off Man <span class="Opta-Icon Opta-IconOff"></span></p><p>On Man <span class="Opta-Icon Opta-IconOn"></span></p>`
    ),
  event("Double", "72", `<p>B. Embolo</p><p class="Opta-Event-Reason Opta-soft"></p>`) +
    event("PenGoal", "123", `<p>G. Xhaka</p>`)
);

const player = (side: "home" | "away", stats: Record<string, number>) => ({
  side,
  minutes: 90,
  stats,
});

const parsed = {
  homeTeamApiId: resolveApiTeamId("", "Argentina"),
  awayTeamApiId: resolveApiTeamId("", "Switzerland"),
  players: [
    player("home", { expectedGoals: 1.234, shots: 9, shots_on_target: 4, passes: 200, accuratePass: 150 }),
    player("away", { expectedGoals: 0.4, shots: 3, shots_on_target: 1, passes: 100, accuratePass: 60 }),
  ],
} as unknown as ParsedOptaFixture;

describe("Opta match timeline", () => {
  it("reads scorers, assists, substitutions and clocks in order", () => {
    const events = parseOptaTimeline(HTML);
    expect(events.map((e) => [e.kind, e.side, e.clockLabel])).toEqual([
      ["goal", "home", "10'"],
      ["yellow_red_card", "away", "72'"],
      ["substitution", "home", "90+2'"],
      ["pen_shootout_goal", "away", "Pens"],
    ]);
    expect(events[0]).toMatchObject({ playerName: "L. Messi", relatedPlayerName: "J. Alvarez" });
    expect(events[2]).toMatchObject({ playerName: "On Man", relatedPlayerName: "Off Man" });
  });

  it("adds player rows up into team stats", () => {
    const detail = buildTournamentMatchDetail(parsed, HTML);
    expect(detail.venue).toBe("Test Park");
    expect(detail.home).toMatchObject({ xg: 1.23, shots: 9, passAccuracyPct: 75, yellowCards: 0 });
    expect(detail.away).toMatchObject({ yellowCards: 1, redCards: 1 });
  });
});

describe("tournament match view", () => {
  const view = (homeName: string, awayName: string) =>
    buildTournamentMatchView({
      homeTeamId: "abc",
      homeName,
      awayName,
      homeGoals: 1,
      awayGoals: 0,
      venue: null,
      competition: "FIFA World Cup 2026",
      roundLabel: "Quarter-final",
      detail: buildTournamentMatchDetail(parsed, HTML),
      prediction: null,
    });

  it("keeps each team's numbers when our fixture lists the teams the other way round", () => {
    expect(view("Argentina", "Switzerland").national.statRows[0]).toMatchObject({ home: "1.23", away: "0.40" });
    const swapped = view("Switzerland", "Argentina");
    expect(swapped.national.statRows[0]).toMatchObject({ home: "0.40", away: "1.23" });
    expect(swapped.match.timeline[0]?.side).toBe("away");
  });
});
