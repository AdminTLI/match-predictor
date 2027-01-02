/** Normalize team names for fuzzy matching across SportMonks ↔ Odds API. */
export function normalizeTeamName(name: string): string {
  return name
    .normalize("NFD")
      .replace(/ł/g, "l")
      .replace(/Ł/g, "l")
      .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/munich/g, "munchen")
    .replace(/koln|cologne/g, "koln")
      .replace(
        /atletico de madrid|atletico madrid|atl\.?\s*madrid|atlético/g,
        "atletico"
      )
      .replace(/athletic club|ath\.?\s*bilbao|athletic bilbao|\bbilbao\b/g, "athletic")
      .replace(
        /deportivo(?: de)?(?: la)? coruna|dep\.?\s*a\.?\s*coruna|a coruna|la coruna/g,
        "coruna"
      )
    .replace(/real sociedad/g, "sociedad")
    .replace(/real betis|betis balompie/g, "betis")
    .replace(/rayo vallecano|\bvallecano\b/g, "rayo")
    .replace(/celta de vigo|celta vigo/g, "celta")
    .replace(/wolverhampton wanderers|\bwolves\b/g, "wolves")
    .replace(/queens park rangers|\bqpr\b/g, "qpr")
      .replace(/nottingham forest|\bnottingham\b/g, "forest")
    .replace(/manchester united/g, "man utd")
    .replace(/manchester city/g, "man city")
    .replace(/ajax amsterdam/g, "ajax")
    .replace(/psv eindhoven/g, "psv")
    .replace(/nec nijmegen|\bnijmegen\b/g, "nec")
    .replace(/sparta rotterdam/g, "sparta")
      .replace(/go ahead eagles/g, "ga eagles")
      .replace(/gks katowice/g, "katowice")
      .replace(/wisla plock/g, "wisla plock")
      .replace(/\bwisla\b(?! plock)/g, "wisla krakow")
      .replace(/\bzaglebie\b(?! lubin)/g, "zaglebie lubin")
      .replace(/\brakow\b(?! czestochowa)/g, "rakow czestochowa")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(
      /\b(fc|afc|cf|sc|sv|ac|as|ss|us|calcio|club|de|the|united|city|town|hotspur)\b/g,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(name: string): Set<string> {
  return new Set(normalizeTeamName(name).split(" ").filter((t) => t.length > 1));
}

/** Jaccard-ish overlap on significant tokens; 1 = exact normalized match. */
export function teamNameSimilarity(a: string, b: string): number {
  const na = normalizeTeamName(a);
  const nb = normalizeTeamName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.92;

  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const t of ta) {
    if (tb.has(t)) inter += 1;
  }
  const union = ta.size + tb.size - inter;
  return union > 0 ? inter / union : 0;
}

export type NamedSides = {
  home_team: string;
  away_team: string;
  commence_time?: string;
};

/** Reject odds events whose commence is farther than this from our kickoff. */
export const ODDS_MATCH_MAX_KICKOFF_DELTA_HOURS = 36;

/** True when book commence_time is close enough to the fixture kickoff. */
export function oddsCommenceAlignsWithKickoff(
  kickoffIso: string | null | undefined,
  commenceIso: string | null | undefined,
  maxDeltaHours: number = ODDS_MATCH_MAX_KICKOFF_DELTA_HOURS
): boolean {
  if (!kickoffIso || !commenceIso) return true;
  const kickoffMs = Date.parse(kickoffIso);
  const commenceMs = Date.parse(commenceIso);
  if (!Number.isFinite(kickoffMs) || !Number.isFinite(commenceMs)) return true;
  const deltaH = Math.abs(commenceMs - kickoffMs) / 3_600_000;
  return deltaH <= maxDeltaHours;
}

/**
 * Pick the best Odds API event for a home/away pair.
 * Prefers high name similarity; ties broken by commence_time closeness.
 * Events more than {@link ODDS_MATCH_MAX_KICKOFF_DELTA_HOURS} from kickoff are skipped
 * so postponed fixtures cannot keep stale book markets.
 */
export function findMatchingEvent<T extends NamedSides>(
  events: T[],
  homeTeam: string,
  awayTeam: string,
  kickoffIso?: string | null
): { event: T; score: number } | null {
  let best: { event: T; score: number } | null = null;
  const kickoffMs = kickoffIso ? Date.parse(kickoffIso) : NaN;

  for (const event of events) {
    const homeScore = teamNameSimilarity(homeTeam, event.home_team);
    const awayScore = teamNameSimilarity(awayTeam, event.away_team);
    // Also try swapped in case home/away labeling differs (rare).
    const swappedHome = teamNameSimilarity(homeTeam, event.away_team);
    const swappedAway = teamNameSimilarity(awayTeam, event.home_team);
    const straight = Math.min(homeScore, awayScore) * 0.5 + (homeScore + awayScore) * 0.25;
    const swapped =
      Math.min(swappedHome, swappedAway) * 0.5 + (swappedHome + swappedAway) * 0.25;
    let score = Math.max(straight, swapped);

    if (Number.isFinite(kickoffMs) && event.commence_time) {
      const commenceMs = Date.parse(event.commence_time);
      if (!Number.isFinite(commenceMs)) continue;
      const deltaH = Math.abs(commenceMs - kickoffMs) / 3_600_000;
      if (deltaH > ODDS_MATCH_MAX_KICKOFF_DELTA_HOURS) continue;
      if (deltaH <= 6) score += 0.05;
      else if (deltaH > 18) score -= 0.08;
    }

    if (!best || score > best.score) {
      best = { event, score };
    }
  }

  if (!best || best.score < 0.55) return null;
  return best;
}
