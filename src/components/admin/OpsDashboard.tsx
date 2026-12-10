"use client";

import { useEffect, useMemo, useState } from "react";
import { AdminKpiRow } from "@/components/admin/AdminKpiRow";
import { AdminSection } from "@/components/admin/AdminSection";
import { AdminTable, AdminTd } from "@/components/admin/AdminTable";
import {
  doneFlag,
  int,
  pct,
  shortDateTime,
} from "@/components/admin/format";
import type { GameweekCoveragePayload } from "@/lib/admin/gameweek-coverage";
import type { SyncStatusPayload } from "@/lib/admin/sync-status";

export function OpsDashboard() {
  const [sync, setSync] = useState<SyncStatusPayload | null>(null);
  const [coverage, setCoverage] = useState<GameweekCoveragePayload | null>(
    null
  );
  const [seasonId, setSeasonId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const qs =
          seasonId !== ""
            ? `?seasonId=${encodeURIComponent(seasonId)}`
            : "";
        const [syncRes, covRes] = await Promise.all([
          fetch("/api/admin/sync-status", { credentials: "same-origin" }),
          fetch(`/api/admin/gameweek-coverage${qs}`, {
            credentials: "same-origin",
          }),
        ]);
        if (!syncRes.ok || !covRes.ok) {
          throw new Error("Failed to load ops data");
        }
        const syncJson = (await syncRes.json()) as SyncStatusPayload;
        const covJson = (await covRes.json()) as GameweekCoveragePayload;
        if (!cancelled) {
          setSync(syncJson);
          setCoverage(covJson);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Load failed");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [seasonId]);

  const filteredRows = useMemo(() => {
    if (!coverage) return [];
    if (!seasonId) return coverage.rows;
    const id = Number(seasonId);
    return coverage.rows.filter((r) => r.seasonId === id);
  }, [coverage, seasonId]);

  if (loading && !sync && !coverage) {
    return <p className="mt-8 text-sm text-slate-500">Loading ops…</p>;
  }

  if (error) {
    return <p className="mt-8 text-sm text-red-600 dark:text-red-400">{error}</p>;
  }

  return (
    <div>
      <AdminSection
        title="Sync health"
        tip={
          <p>
            Last successful SportMonks phases from glpm_daily_sync_windows.
            Stale means a due time passed without the done flag.
          </p>
        }
      >
        <AdminKpiRow
          items={[
            {
              label: "Morning",
              value: shortDateTime(
                sync?.health.phases.find((p) => p.phase === "morning")
                  ?.lastSuccessAt
              ),
            },
            {
              label: "Lineup",
              value: shortDateTime(
                sync?.health.phases.find((p) => p.phase === "lineup")
                  ?.lastSuccessAt
              ),
            },
            {
              label: "Results",
              value: shortDateTime(
                sync?.health.phases.find((p) => p.phase === "results")
                  ?.lastSuccessAt
              ),
            },
            {
              label: "Refresh",
              value: shortDateTime(
                sync?.health.phases.find((p) => p.phase === "refresh")
                  ?.lastSuccessAt
              ),
            },
            {
              label: "Failed hints",
              value: int(sync?.health.failedFixtureHints ?? 0),
              tip: <p>Sum of failed counts found in phase summary JSON.</p>,
            },
            {
              label: "Stale",
              value: int(sync?.health.staleWindows.length ?? 0),
            },
          ]}
        />
        {(sync?.health.staleWindows.length ?? 0) > 0 ? (
          <div className="mt-6">
            <AdminTable
              headers={["Matchday", "Phase", "Due"]}
              empty={!sync?.health.staleWindows.length}
            >
              {sync?.health.staleWindows.map((row) => (
                <tr
                  key={`${row.match_date}-${row.phase}`}
                  className="border-b border-glass-border/40"
                >
                  <AdminTd>{row.match_date}</AdminTd>
                  <AdminTd>{row.phase}</AdminTd>
                  <AdminTd mono>{shortDateTime(row.dueAt)}</AdminTd>
                </tr>
              ))}
            </AdminTable>
          </div>
        ) : null}
      </AdminSection>

      <AdminSection
        title="Collection schedule"
        tip={
          <div className="space-y-2">
            <p>Matchday windows and due times for lineup, results, and refresh.</p>
            <ul className="list-disc space-y-1 pl-4">
              {(sync?.cronLegend ?? []).map((item) => (
                <li key={item.id}>
                  <span className="font-semibold">{item.label}</span> (
                  {item.source}): {item.schedule}. {item.detail}
                </li>
              ))}
            </ul>
          </div>
        }
      >
        <AdminTable
          headers={[
            "Date",
            "Fixtures",
            "Lineup",
            "Results",
            "Refresh",
            "Lineup due",
            "Results due",
          ]}
          empty={!sync?.windows.length}
        >
          {(sync?.windows ?? []).slice(0, 21).map((w) => (
            <tr
              key={w.match_date}
              className="border-b border-glass-border/40"
            >
              <AdminTd>{w.match_date}</AdminTd>
              <AdminTd mono>
                {w.empty_matchday ? "Empty" : int(w.fixture_ids?.length ?? 0)}
              </AdminTd>
              <AdminTd>{doneFlag(w.lineup_done)}</AdminTd>
              <AdminTd>{doneFlag(w.results_done)}</AdminTd>
              <AdminTd>{doneFlag(w.refresh_done)}</AdminTd>
              <AdminTd mono>{shortDateTime(w.lineup_due_at)}</AdminTd>
              <AdminTd mono>{shortDateTime(w.results_due_at)}</AdminTd>
            </tr>
          ))}
        </AdminTable>
      </AdminSection>

      <AdminSection
        title="xG completeness"
        tip={
          <p>
            Share of finished fixtures with non-proxy provider xG. Pass bar is
            70%, matching the sm-xg audit.
          </p>
        }
      >
        <AdminTable
          headers={["League", "Finished", "Provider xG", "Pct", "Pass"]}
          empty={!coverage?.xgByLeague.length}
        >
          {(coverage?.xgByLeague ?? []).map((row) => (
            <tr
              key={`${row.seasonId}-${row.leagueSmId}`}
              className="border-b border-glass-border/40"
            >
              <AdminTd>{row.leagueName}</AdminTd>
              <AdminTd mono>{int(row.finished)}</AdminTd>
              <AdminTd mono>{int(row.withProviderXg)}</AdminTd>
              <AdminTd mono>{pct(row.providerXgPct)}</AdminTd>
              <AdminTd>{row.passes ? "Yes" : "No"}</AdminTd>
            </tr>
          ))}
        </AdminTable>
      </AdminSection>

      <AdminSection
        title="Gameweek storage"
        tip={
          <p>
            Per gameweek counts of fixtures and which layers are saved for
            finished matches (provider xG, events, L2 features, raw payload).
          </p>
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <label className="text-sm text-slate-500 dark:text-slate-400">
            Season
            <select
              className="ml-2 rounded-md border border-glass-border bg-transparent px-2 py-1 text-sm text-foreground"
              value={seasonId}
              onChange={(e) => setSeasonId(e.target.value)}
            >
              <option value="">All</option>
              {(coverage?.seasons ?? []).map((s) => (
                <option key={s.seasonId} value={String(s.seasonId)}>
                  {s.leagueName} ({s.seasonId})
                </option>
              ))}
            </select>
          </label>
        </div>
        <AdminTable
          headers={[
            "League",
            "GW",
            "Fixtures",
            "Finished",
            "xG %",
            "Events %",
            "Features %",
            "Payload %",
          ]}
          empty={!filteredRows.length}
        >
          {filteredRows.map((row) => (
            <tr
              key={`${row.seasonId}-${row.gameweek}`}
              className="border-b border-glass-border/40"
            >
              <AdminTd>{row.leagueName}</AdminTd>
              <AdminTd mono>{int(row.gameweek)}</AdminTd>
              <AdminTd mono>{int(row.fixtures)}</AdminTd>
              <AdminTd mono>{int(row.finished)}</AdminTd>
              <AdminTd mono>{pct(row.providerXgPct)}</AdminTd>
              <AdminTd mono>{pct(row.eventsPct)}</AdminTd>
              <AdminTd mono>{pct(row.featuresPct)}</AdminTd>
              <AdminTd mono>{pct(row.payloadPct)}</AdminTd>
            </tr>
          ))}
        </AdminTable>
      </AdminSection>

      <AdminSection
        title="Data freshness"
        tip={
          <p>
            Oldest unfinished fixtures past kickoff that still lack provider xG
            or events.
          </p>
        }
      >
        <AdminTable
          headers={["Kickoff", "Match", "League", "Missing"]}
          empty={!coverage?.freshness.length}
        >
          {(coverage?.freshness ?? []).map((row) => (
            <tr
              key={row.matchSmId}
              className="border-b border-glass-border/40"
            >
              <AdminTd mono>{shortDateTime(row.kickoffAt)}</AdminTd>
              <AdminTd>
                {row.homeTeam ?? "Home"} - {row.awayTeam ?? "Away"}
              </AdminTd>
              <AdminTd>{row.leagueName}</AdminTd>
              <AdminTd>
                {[
                  row.missingProviderXg ? "xG" : null,
                  row.missingEvents ? "events" : null,
                ]
                  .filter(Boolean)
                  .join(", ") || "-"}
              </AdminTd>
            </tr>
          ))}
        </AdminTable>
      </AdminSection>
    </div>
  );
}
