"use client";

import { useEffect, useMemo, useState } from "react";
import { AdminSection } from "@/components/admin/AdminSection";
import { AdminTable, AdminTd } from "@/components/admin/AdminTable";
import { CollectionSchedulePanel } from "@/components/admin/CollectionSchedulePanel";
import { GameweekStoragePanel } from "@/components/admin/GameweekStoragePanel";
import { SyncHealthPanel } from "@/components/admin/SyncHealthPanel";
import { XgCompletenessPanel } from "@/components/admin/XgCompletenessPanel";
import { shortDateTime } from "@/components/admin/format";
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

  const filteredCoverage = useMemo((): GameweekCoveragePayload | null => {
    if (!coverage) return null;
    if (!seasonId) return coverage;
    const id = Number(seasonId);
    return {
      ...coverage,
      rows: coverage.rows.filter((r) => r.seasonId === id),
      xgByLeague: coverage.xgByLeague.filter((r) => r.seasonId === id),
    };
  }, [coverage, seasonId]);

  if (loading && !sync && !coverage) {
    return <p className="mt-8 text-sm text-slate-500">Loading ops…</p>;
  }

  if (error) {
    return <p className="mt-8 text-sm text-red-600 dark:text-red-400">{error}</p>;
  }

  return (
    <div>
      <SyncHealthPanel sync={sync} />
      <CollectionSchedulePanel sync={sync} />
      <XgCompletenessPanel coverage={filteredCoverage} />
      <GameweekStoragePanel
        coverage={filteredCoverage}
        seasonId={seasonId}
        onSeasonChange={setSeasonId}
      />

      <AdminSection
        title="Data Freshness"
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
