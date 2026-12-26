"use client";

import { useState } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { HomeLeagueTabs } from "@/components/glpm/HomeLeagueTabs";
import type { GlpmStandingRow } from "@/lib/glpm/hub-types";
import { clubTeamPageHrefFromName } from "@/lib/glpm/team-slug";
import {
  standingZoneForRank,
  standingZoneLabel,
  standingZonesForLeague,
  type StandingZoneKind,
} from "@/lib/glpm/standings-zones";

export type HomeStandingsLeague = {
  leagueName: string;
  competitionId: number | null;
  seasonId: number | null;
  seasonName: string | null;
  rows: GlpmStandingRow[];
};

const ZONE_ROW_CLASS: Record<StandingZoneKind, string> = {
  champions_league:
    "bg-sky-500/10 dark:bg-sky-400/15 shadow-[inset_3px_0_0_0] shadow-sky-500/50",
  europa_league:
    "bg-orange-500/10 dark:bg-orange-400/15 shadow-[inset_3px_0_0_0] shadow-orange-500/50",
  conference_league:
    "bg-emerald-500/10 dark:bg-emerald-400/15 shadow-[inset_3px_0_0_0] shadow-emerald-500/50",
  promotion:
    "bg-violet-500/10 dark:bg-violet-400/15 shadow-[inset_3px_0_0_0] shadow-violet-500/50",
  promotion_playoff:
    "bg-amber-500/10 dark:bg-amber-400/15 shadow-[inset_3px_0_0_0] shadow-amber-500/50",
  relegation:
    "bg-rose-500/10 dark:bg-rose-400/15 shadow-[inset_3px_0_0_0] shadow-rose-500/50",
};

const ZONE_LEGEND: Array<{ kind: StandingZoneKind; swatch: string }> = [
  { kind: "promotion", swatch: "bg-violet-500/40" },
  { kind: "promotion_playoff", swatch: "bg-amber-500/40" },
  { kind: "champions_league", swatch: "bg-sky-500/40" },
  { kind: "europa_league", swatch: "bg-orange-500/40" },
  { kind: "conference_league", swatch: "bg-emerald-500/40" },
  { kind: "relegation", swatch: "bg-rose-500/40" },
];

function FormDots({ form }: { form: GlpmStandingRow["form"] }) {
  if (!form.length) {
    return <span className="text-muted">-</span>;
  }
  return (
    <span className="inline-flex gap-0.5" aria-label={`Form ${form.join(" ")}`}>
      {form.map((r, i) => (
        <span
          key={`${r}-${i}`}
          className={`inline-flex h-4 w-4 items-center justify-center rounded-sm text-[9px] font-bold text-white ${
            r === "W"
              ? "bg-emerald-600"
              : r === "D"
                ? "bg-slate-400 dark:bg-slate-500"
                : "bg-rose-600"
          }`}
        >
          {r}
        </span>
      ))}
    </span>
  );
}

function RankMovement({ row }: { row: GlpmStandingRow }) {
  const movement = row.rankMovement ?? "new";
  const places = Math.abs(row.rankDelta ?? 0);
  const up = movement === "up" && places > 0;
  const down = movement === "down" && places > 0;

  return (
    <span
      className={`inline-flex h-4 w-8 shrink-0 items-center gap-0.5 text-[10px] font-semibold ${
        up
          ? "text-emerald-600 dark:text-emerald-400"
          : down
            ? "text-rose-600 dark:text-rose-400"
            : "invisible"
      }`}
      aria-hidden={!up && !down}
      aria-label={
        up
          ? `Moved up ${places} ${places === 1 ? "place" : "places"}`
          : down
            ? `Moved down ${places} ${places === 1 ? "place" : "places"}`
            : undefined
      }
      title={up ? `Up ${places}` : down ? `Down ${places}` : undefined}
    >
      <span aria-hidden="true">{down ? "▼" : "▲"}</span>
      <span className="w-4 tabular-nums">{up || down ? places : 0}</span>
    </span>
  );
}

function StandingsZoneLegend({
  leagueName,
  showEuropean,
  showPromotion,
  showPromotionPlayoff,
  showRelegation,
}: {
  leagueName: string;
  showEuropean: boolean;
  showPromotion: boolean;
  showPromotionPlayoff: boolean;
  showRelegation: boolean;
}) {
  const items = ZONE_LEGEND.filter((item) => {
    if (item.kind === "promotion") return showPromotion;
    if (item.kind === "promotion_playoff") return showPromotionPlayoff;
    if (item.kind === "relegation") return showRelegation;
    return showEuropean;
  });
  if (!items.length) return null;

  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-muted">
      {items.map((item) => (
        <li key={item.kind} className="inline-flex items-center gap-1.5">
          <span
            className={`inline-block h-2.5 w-2.5 rounded-sm ${item.swatch}`}
            aria-hidden="true"
          />
          <span>{standingZoneLabel(item.kind, leagueName)}</span>
        </li>
      ))}
    </ul>
  );
}

function StandingsTable({
  rows,
  seasonId,
  competitionId,
  leagueName,
  variant,
}: {
  rows: GlpmStandingRow[];
  seasonId: number | null;
  competitionId: number | null;
  leagueName: string;
  variant: "app" | "marketing";
}) {
  if (!rows.length) {
    return (
      <p className="text-sm text-muted">
        Standings are not available yet. Finished matches will fill this table.
      </p>
    );
  }

  const zones = standingZonesForLeague({ competitionId, leagueName });
  const showEuropean = Boolean(
    zones.championsLeague || zones.europaLeague || zones.conferenceLeague
  );
  const showPromotion = Boolean(zones.promotion);
  const showPromotionPlayoff = Boolean(zones.promotionPlayoff);
  const showRelegation = zones.relegationPlaces > 0;

  return (
    <div>
      <StandingsZoneLegend
        leagueName={leagueName}
        showEuropean={showEuropean}
        showPromotion={showPromotion}
        showPromotionPlayoff={showPromotionPlayoff}
        showRelegation={showRelegation}
      />
      <div className="table-h-scroll standings-table-scroll overflow-y-hidden rounded-2xl border border-glass-border bg-surface/40">
        <table className="w-full min-w-[40rem] table-fixed text-left text-xs sm:text-sm md:min-w-0">
          <thead>
            <tr className="border-b border-glass-border text-muted">
              <th className="w-[4.25rem] pb-2.5 pl-3 pr-1 pt-3 font-semibold md:w-[4.75rem]">#</th>
              <th className="min-w-0 pb-2.5 pr-2 pt-3 font-semibold md:pr-3">Team</th>
              <th className="w-7 px-0.5 pb-2.5 pt-3 text-center font-semibold md:w-8 md:px-1">P</th>
              <th className="w-7 px-0.5 pb-2.5 pt-3 text-center font-semibold md:w-8 md:px-1">W</th>
              <th className="w-7 px-0.5 pb-2.5 pt-3 text-center font-semibold md:w-8 md:px-1">D</th>
              <th className="w-7 px-0.5 pb-2.5 pt-3 text-center font-semibold md:w-8 md:px-1">L</th>
              <th className="w-8 px-0.5 pb-2.5 pt-3 text-center font-semibold md:w-9 md:px-1">GF</th>
              <th className="w-8 px-0.5 pb-2.5 pt-3 text-center font-semibold md:w-9 md:px-1">GA</th>
              <th className="w-8 px-0.5 pb-2.5 pt-3 text-center font-semibold md:w-9 md:px-1">GD</th>
              <th className="w-8 px-0.5 pb-2.5 pt-3 text-center font-semibold md:w-9 md:px-1">Pts</th>
              <th className="w-[6.75rem] pb-2.5 pl-1.5 pr-3 pt-3 font-semibold md:w-[7rem] md:pl-2">Form</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const gd =
                row.goalDifference > 0
                  ? `+${row.goalDifference}`
                  : String(row.goalDifference);
              const teamHref = clubTeamPageHrefFromName(row.teamName, seasonId, competitionId);
              const zone = standingZoneForRank(row.rank, rows.length, zones);
              return (
                <tr
                  key={row.teamSmId}
                  className={`border-b border-glass-border/60 last:border-0 ${
                    zone ? ZONE_ROW_CLASS[zone] : ""
                  }`}
                  title={zone ? standingZoneLabel(zone, leagueName) : undefined}
                >
                  <td className="w-[4.25rem] py-2.5 pl-3 pr-1 md:w-[4.75rem]">
                    <span className="flex items-center gap-1">
                      <span className="w-5 shrink-0 tabular-nums text-muted">{row.rank}</span>
                      <RankMovement row={row} />
                    </span>
                  </td>
                  <td className="min-w-0 py-2.5 pr-2 md:pr-3">
                    {variant === "marketing" ? (
                      <span className="block truncate font-semibold text-foreground" title={row.teamName}>
                        {row.teamName}
                      </span>
                    ) : (
                      <Link
                        href={teamHref}
                        className="block truncate font-semibold text-foreground hover:text-primary hover:underline"
                        title={row.teamName}
                      >
                        {row.teamName}
                      </Link>
                    )}
                  </td>
                  <td className="px-0.5 py-2.5 text-center tabular-nums md:px-1">{row.played}</td>
                  <td className="px-0.5 py-2.5 text-center tabular-nums md:px-1">{row.won}</td>
                  <td className="px-0.5 py-2.5 text-center tabular-nums md:px-1">{row.drawn}</td>
                  <td className="px-0.5 py-2.5 text-center tabular-nums md:px-1">{row.lost}</td>
                  <td className="px-0.5 py-2.5 text-center tabular-nums md:px-1">{row.goalsFor}</td>
                  <td className="px-0.5 py-2.5 text-center tabular-nums md:px-1">{row.goalsAgainst}</td>
                  <td className="px-0.5 py-2.5 text-center tabular-nums md:px-1">{gd}</td>
                  <td className="px-0.5 py-2.5 text-center font-semibold tabular-nums md:px-1">
                    {row.points}
                  </td>
                  <td className="py-2.5 pl-1.5 pr-3 md:pl-2">
                    <FormDots form={row.form} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function HomeLeagueStandingsPanel({
  leagues,
  variant = "app",
}: {
  leagues: HomeStandingsLeague[];
  /** Marketing home: signup CTA instead of League xG hub link. */
  variant?: "app" | "marketing";
}) {
  const tabs = leagues.map((l) => ({ id: l.leagueName, label: l.leagueName }));
  const [activeId, setActiveId] = useState(tabs[0]?.id ?? "");
  const active = leagues.find((l) => l.leagueName === activeId) ?? leagues[0] ?? null;
  const isMarketing = variant === "marketing";
  const hubHref =
    active?.competitionId != null
      ? `/league?competitionId=${active.competitionId}${
          active.seasonId != null ? `&seasonId=${active.seasonId}` : ""
        }`
      : "/league";

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="type-section-title">League Standings</h2>
          {active?.seasonName ? (
            <p className="mt-1 text-xs text-muted">{active.seasonName}</p>
          ) : null}
        </div>
        {isMarketing ? (
          <Link
            href="/beta"
            className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden />
            Unlock League xG
          </Link>
        ) : (
          <Link href={hubHref} className="shrink-0 text-sm font-semibold text-primary hover:underline">
            League xG →
          </Link>
        )}
      </div>
      {tabs.length ? (
        <HomeLeagueTabs
          leagues={tabs}
          activeId={active?.leagueName ?? activeId}
          onSelect={setActiveId}
          ariaLabel="Standings leagues"
        />
      ) : null}

      <div className="mt-4" role="tabpanel">
        {active ? (
          <StandingsTable
            key={active.leagueName}
            rows={active.rows}
            seasonId={active.seasonId}
            competitionId={active.competitionId}
            leagueName={active.leagueName}
            variant={variant}
          />
        ) : (
          <p className="text-sm text-muted">No standings available yet.</p>
        )}
      </div>
    </div>
  );
}
