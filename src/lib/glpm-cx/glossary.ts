/**
 * Plain-language glossary for GLPM Insights / Contextual Extension UI.
 * Tips describe what a reader should notice. They do not describe calculations.
 */

export type GlossaryEntry = {
  /** Short title for the tip */
  label: string;
  /** What the chart shows */
  what: string;
  /** How to read the chart */
  how: string;
  /** Optional honesty note */
  caveat?: string;
};

export const GLPM_CX_GLOSSARY = {
  modelBadge: {
    label: "GLPM vs GLPM-CX",
    what: "GLPM is the club model. GLPM-CX starts from that view and then accounts for rest, travel, lineup, and recent form.",
    how: "Use Base to see the club model on its own. Use With context to see how the match setting changes the picture.",
  },
  homeAwayXg: {
    label: "Match overview",
    what: "Win chance for home, draw, and away, with the model's fair odds under each outcome. The tiles are expected goals and fair home and away prices.",
    how: "A higher win chance means the model leans more toward that result. Fair odds are the prices that match those chances, with no bookmaker margin.",
    caveat:
      "Expected goals are an estimate of chance quality, not a promise of the score.",
  },
  winProbDonut: {
    label: "Match winner probabilities",
    what: "Chance of a home win, draw, or away win.",
    how: "The longer side of the bar is the result the model favours.",
  },
  fairOdds: {
    label: "Model fair odds",
    what: "Decimal odds that match the model chance, with no bookmaker margin.",
    how: "A longer book price than the fair price is where the model sees more value.",
  },
  scoreHeatmap: {
    label: "Score probability matrix",
    what: "Chance of each exact scoreline. The most likely scores are listed beside the grid.",
    how: "A stronger cell is a more likely score. Read across for away goals and down for home goals.",
  },
  primaryRadar: {
    label: "Primary rating radar",
    what: "A side-by-side view of each team's main ratings.",
    how: "A shape that reaches further on an axis is stronger in that part of the game.",
  },
  domainBars: {
    label: "Domain breakdown",
    what: "Attack, defence, and goalkeeper skills for each team. Home is on the left, away on the right.",
    how: "A longer bar means that team is stronger in that skill.",
    caveat:
      "A skill is left out when the ratings do not separate the teams.",
  },
  componentGauge: {
    label: "Component ratings",
    what: "Finer team scores, such as set-piece threat or box protection.",
    how: "Use them to see which parts of each side's game are stronger.",
  },
  setPieceGauge: {
    label: "Set-piece matchup",
    what: "How one side's set-piece attack compares with the other's set-piece defence.",
    how: "The cross figures show which side has the better set-piece matchup.",
    caveat:
      "If the ratings do not separate the teams, this section stays quiet.",
  },
  interactions: {
    label: "Matchup interactions",
    what: "Where one team's strength meets the other team's weakness.",
    how: "The side named on each row is the one with the better matchup in that contest. A longer bar means a clearer edge.",
  },
  styleBadges: {
    label: "Tactical style labels",
    what: "Short labels for how a team tends to play, such as a high press or a low block.",
    how: "Use the labels as a guide to the team's usual approach.",
    caveat:
      "Pressing here is read from match actions. A lower pressing figure means a more intense press.",
  },
  styleMatchup: {
    label: "Style confrontation",
    what: "Season-average possession and pressing for each side.",
    how: "More possession means that side tends to have the ball more. A lower pressing figure means a more intense press.",
    caveat:
      "These are season habits, not a forecast of how this match will be played.",
  },
  vsStyleLift: {
    label: "Performance vs opponent style",
    what: "How each team's chance creation changes against a given opponent style. A positive figure means that team creates more than usual against that style. A negative figure means it creates less.",
    how: "The style name is the opponent's style. n is the number of matches behind the figure.",
    caveat: "A small number of matches can swing the figure. Treat it as a tendency, not a forecast for this match.",
  },
  seasonProgress: {
    label: "Season progress",
    what: "How each team's league position, expected-goals position, and recent chance difference have moved through the season.",
    how: "A rising line on the rank charts means a better position. Momentum shows which side has been creating the clearer chances lately.",
  },
  overUnder: {
    label: "Over / Under goals",
    what: "Chance that total goals land over or under each line.",
    how: "Compare the over and under bars for the same line. The taller bar is the more likely side.",
  },
  btts: {
    label: "Both teams to score",
    what: "Chance that both sides score, and the chance that one side or neither side scores.",
    how: "The longer bar is the more likely outcome.",
  },
  asianHandicap: {
    label: "Asian handicap",
    what: "Chance each side covers the handicap line. Home keeps the listed line, and away shows the opposite line.",
    how: "Read each row as one line. The higher cover chance is the side the model favours on that line.",
  },
  europeanHandicap: {
    label: "European handicap",
    what: "Three-way handicap result: the home side, the draw, or the away side after the handicap is applied.",
    how: "Each selection names the team or the draw with that handicap.",
  },
  goalRanges: {
    label: "Goal ranges",
    what: "Chance that the match, or one team, lands in a band of goals.",
    how: "Use the bands to see whether the model expects a low, medium, or high scoring outcome.",
  },
  doubleChance: {
    label: "Double chance",
    what: "Three combined results: home or draw, either team to win, and draw or away.",
    how: "The longer bar is the more likely of those combined results. Either team to win misses only if the match is a draw.",
  },
  teamTotals: {
    label: "Team goal totals",
    what: "Chance that each team scores over or under a goal line.",
    how: "Read each row as one line for the home side and the away side.",
  },
  valueEdge: {
    label: "Value opportunities",
    what: "Whether a book price is longer than the model's fair price, checked against this league's past prediction results when that history is available.",
    how: "A positive edge means the book price is longer than the model thinks is fair. Confidence, stake, and action summarise how strongly the past results support that view.",
  },
  restCongestion: {
    label: "Rest days",
    what: "How many days each team has had between matches.",
    how: "Short rest can leave a side less fresh. A normal gap is the baseline, and extra rest does not keep adding to the outlook.",
  },
  travel: {
    label: "Travel distance",
    what: "How far the away side travels to the venue.",
    how: "A long trip can take a little off the travelling side's outlook.",
  },
  altitude: {
    label: "Venue altitude",
    what: "Club predictions do not change for altitude.",
    how: "Altitude is left out of club league predictions.",
  },
  weather: {
    label: "Weather context",
    what: "Forecast conditions at the home venue around kickoff.",
    how: "Hover a time on the forecast to see rain, temperature, and wind. The forecast is for information only and does not change expected goals.",
    caveat: "If the forecast is missing, the page leaves weather blank.",
  },
  lineupImpact: {
    label: "Lineup availability impact",
    what: "How the starting eleven, including absences and likely replacements, changes each side's expected goals.",
    how: "The pitch uses the predicted eleven until the official eleven is confirmed. Editing the pitch changes the view. The context figure follows the lineup used for the prediction.",
    caveat: "If a preferred eleven is missing, the pitch can still show the next available players.",
  },
  xgWaterfall: {
    label: "Base xG to context-adjusted xG",
    what: "How rest, travel, lineup, and recent form move each side's expected goals away from the base view.",
    how: "A factor that stays level does not change the projection. A lower figure means that factor takes expected goals away. A higher figure means it adds expected goals.",
  },
  finishingDelta: {
    label: "Finishing differential",
    what: "Season goals compared with the chances the team created. Positive means the team scored more than those chances. Negative means it scored less.",
    how: "Use it as a finishing tendency across the season, not as a rating of this match.",
    caveat:
      "The Finishing rating on the radar is a separate team rating.",
  },
  cornersCards: {
    label: "Corners and cards",
    what: "Expected corners and yellow cards for the match.",
    how: "Home and away corners show which side is expected to win more corners.",
  },
  playerProps: {
    label: "Player shots, xG, and xA",
    what: "Shot, shot-on-target, expected-goal, and expected-assist lines for outfield players in the starting eleven.",
    how: "These lines describe the players in the eleven used for this prediction.",
  },
  shotMarkets: {
    label: "Match shots and shots on target",
    what: "Expected total shots and shots on target.",
    how: "Use the lines to see whether the model expects a high or low shot count.",
  },
  seasonSim: {
    label: "Season outlook",
    what: "Title, top-four, and relegation chances from the remaining fixtures.",
    how: "A higher chance means that outcome comes up more often across the remaining matches.",
  },
  proxyHonesty: {
    label: "Data quality",
    what: "Some seasons have less complete chance and pressing data.",
    how: "When the richer event data is missing, the ratings still describe team strength, and the raw volumes need more caution.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export type GlossaryKey = keyof typeof GLPM_CX_GLOSSARY;

export function glossaryTipBody(key: GlossaryKey): string {
  const e: GlossaryEntry = GLPM_CX_GLOSSARY[key];
  const parts = [`${e.what}`, `How: ${e.how}`];
  if (e.caveat) parts.push(`Note: ${e.caveat}`);
  return parts.join(" ");
}
