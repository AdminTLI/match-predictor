import type { LiveScoreMatch, LiveScoreSide } from "@/lib/glpm/live-scores/types";
import type { TournamentPrediction } from "@/lib/world-cup/load-tournament-match-data";
import type { TournamentMatchDetail, TournamentTeamStats } from "@/lib/world-cup/opta-match-detail";
import { resolveApiTeamId } from "@/lib/world-cup/resolve-api-team-id";

/** The parts of the finished-match view that only apply to national team games. */
export type NationalMatchExtras = {
  attendance: string | null;
  referee: string | null;
  statRows: Array<{ label: string; home: string; away: string }>;
  statsNote: string | null;
  /** The model predicts 90 minutes, so knockout games are judged on this score. */
  score90: { home: number; away: number } | null;
};

export type TournamentMatchView = { match: LiveScoreMatch; national: NationalMatchExtras };

export type TournamentMatchInput = {
  homeTeamId: string | null | undefined;
  homeName: string;
  awayName: string;
  homeGoals: number;
  awayGoals: number;
  venue: string | null | undefined;
  competition: string;
  roundLabel: string;
  /** Set for knockout games that went past 90 minutes. */
  decidedBy?: "regulation" | "extra_time" | "penalties";
  score90?: { home: number; away: number } | null;
  detail: TournamentMatchDetail;
  prediction: TournamentPrediction | null;
};

const STATUS_LABEL = { regulation: "FT", extra_time: "AET", penalties: "Pens" } as const;

/** Opta can list a neutral-ground game the other way round from our fixture. */
function swapSides(detail: TournamentMatchDetail): TournamentMatchDetail {
  const flip = (side: LiveScoreSide): LiveScoreSide => (side === "home" ? "away" : "home");
  return {
    ...detail,
    homeTeamApiId: detail.awayTeamApiId,
    awayTeamApiId: detail.homeTeamApiId,
    home: detail.away,
    away: detail.home,
    timeline: detail.timeline.map((e) => ({ ...e, side: flip(e.side) })),
  };
}

function statRows(home: TournamentTeamStats, away: TournamentTeamStats) {
  const row = (label: string, format: (s: TournamentTeamStats) => string | number | null) => ({
    label,
    home: String(format(home) ?? "-"),
    away: String(format(away) ?? "-"),
  });
  return [
    row("xG", (s) => s.xg?.toFixed(2) ?? null),
    row("Shots (SoT)", (s) => `${s.shots ?? "-"} (${s.shotsOnTarget ?? "-"})`),
    row("Corners", (s) => s.corners),
    row("Passes", (s) => s.passes),
    row("Pass accuracy", (s) => (s.passAccuracyPct == null ? null : `${s.passAccuracyPct}%`)),
    row("Tackles", (s) => s.tackles),
    row("Offsides", (s) => s.offsides),
    row("Fouls", (s) => s.fouls),
    row("Yellow cards", (s) => s.yellowCards),
    row("Red cards", (s) => s.redCards),
  ];
}

/** Shape a tournament result so the league finished-match view can render it. */
export function buildTournamentMatchView(input: TournamentMatchInput): TournamentMatchView {
  const homeApiId = resolveApiTeamId(input.homeTeamId ?? "", input.homeName);
  const detail =
    homeApiId === input.detail.awayTeamApiId ? swapSides(input.detail) : input.detail;
  const metrics = (s: TournamentTeamStats) => ({
    possessionPct: null,
    shots: s.shots,
    shotsOnTarget: s.shotsOnTarget,
    corners: s.corners,
    xg: s.xg,
  });
  const actual = (s: TournamentTeamStats) => ({
    xg: s.xg,
    shots: s.shots,
    shotsOnTarget: s.shotsOnTarget,
    possession: null,
    ppda: null,
    corners: s.corners,
    yellowCards: s.yellowCards,
    redCards: s.redCards,
  });

  return {
    match: {
      matchSmId: 0,
      leagueName: input.competition,
      countryIso: "",
      countryName: "",
      stadiumName: detail.venue ?? input.venue ?? "Venue not recorded",
      gameweek: null,
      roundLabel: input.roundLabel,
      homeTeamName: input.homeName,
      awayTeamName: input.awayName,
      homeTeamSmId: 0,
      awayTeamSmId: 0,
      homeLogoUrl: null,
      awayLogoUrl: null,
      homeScore: input.homeGoals,
      awayScore: input.awayGoals,
      statusLabel: STATUS_LABEL[input.decidedBy ?? "regulation"],
      minute: null,
      durationMinutes: detail.wentToExtraTime ? 120 : 90,
      kickoffAt: null,
      timeline: detail.timeline,
      homeMetrics: metrics(detail.home),
      awayMetrics: metrics(detail.away),
      prediction: input.prediction && {
        ...input.prediction,
        bttsYes: input.prediction.bttsYes ?? NaN,
      },
      actualHomeStats: actual(detail.home),
      actualAwayStats: actual(detail.away),
    },
    national: {
      attendance: detail.attendance,
      referee: detail.referee,
      statRows: statRows(detail.home, detail.away),
      statsNote: detail.wentToExtraTime
        ? "xG and cards include extra time. The other stats cover the first 90 minutes."
        : null,
      score90: input.score90 ?? null,
    },
  };
}
