export type UpcomingFixtureRow = {
  matchSmId: number;
  matchDate: string | null;
  kickoffAt: string | null;
  homeTeamSmId: number;
  awayTeamSmId: number;
  homeName: string;
  awayName: string;
  homeLogoUrl: string;
  awayLogoUrl: string;
  competition: string | null;
  venue: string | null;
  isHome: boolean;
  opponentName: string;
  opponentSmId: number;
  opponentLogoUrl: string;
};

export function sortUpcomingFixtures<T extends { kickoffAt: string | null; matchDate: string | null }>(
  rows: T[]
): T[] {
  return [...rows].sort((a, b) => {
    const aKey = a.kickoffAt ?? a.matchDate ?? "9999";
    const bKey = b.kickoffAt ?? b.matchDate ?? "9999";
    return aKey.localeCompare(bKey);
  });
}

export function formatMatchDateLabel(matchDate: string | null, kickoffAt: string | null): string {
  const iso = kickoffAt ?? (matchDate ? `${matchDate}T12:00:00` : null);
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return matchDate ?? "-";
  const dateLabel = date.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  if (!kickoffAt) return dateLabel;
  const timeLabel = date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${dateLabel} ${timeLabel}`;
}
