import { DISPLAY_LOCALE, formatCalendarDateLongLocal } from "@/lib/utils/kickoff-display";

function parseLocalYmd(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1, 12, 0, 0);
}

export function MatchdaySpine({
  day,
  dayTone,
  isFirst,
}: {
  day: string;
  dayTone: 0 | 1;
  isFirst: boolean;
}) {
  const date = parseLocalYmd(day);
  const weekday = date
    .toLocaleDateString(DISPLAY_LOCALE, { weekday: "short" })
    .toUpperCase();
  const dayNum = date.toLocaleDateString(DISPLAY_LOCALE, { day: "numeric" });
  const month = date
    .toLocaleDateString(DISPLAY_LOCALE, { month: "short" })
    .toUpperCase();
  const fullLabel = formatCalendarDateLongLocal(day);

  return (
    <div
      className={`glpm-day-spine glpm-day-tone-${dayTone}`}
      role="separator"
      aria-label={fullLabel}
    >
      <div className="glpm-day-spine-rail glpm-day-spine-rail-top" aria-hidden />
      <div className="glpm-day-spine-board">
        {isFirst ? <span className="glpm-day-spine-tag">Next</span> : null}
        <span className="glpm-day-spine-weekday">{weekday}</span>
        <span className="glpm-day-spine-rule" aria-hidden />
        <span className="glpm-day-spine-date">{dayNum}</span>
        <span className="glpm-day-spine-month">{month}</span>
      </div>
      <div className="glpm-day-spine-rail glpm-day-spine-rail-bottom" aria-hidden />
    </div>
  );
}
