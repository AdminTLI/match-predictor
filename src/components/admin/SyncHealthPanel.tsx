"use client";

import { useMemo, useState } from "react";
import { AdminKpiRow } from "@/components/admin/AdminKpiRow";
import { AdminSection } from "@/components/admin/AdminSection";
import {
  int,
  matchdayLabel,
  relativeTime,
  shortDateTime,
} from "@/components/admin/format";
import type {
  SyncHealthPhase,
  SyncStatusPayload,
} from "@/lib/admin/sync-status";

const PHASE_COPY: Record<
  SyncHealthPhase["phase"],
  { label: string; detail: string }
> = {
  morning: {
    label: "Morning",
    detail: "Schedule / squad refresh window",
  },
  lineup: {
    label: "Lineup",
    detail: "Confirmed lineups before kickoff",
  },
  results: {
    label: "Results",
    detail: "Final scores and post-match ingest",
  },
  refresh: {
    label: "Refresh",
    detail: "Follow-up stats after results",
  },
};

function phaseFreshness(
  lastSuccessAt: string | null,
  nowMs: number
): "fresh" | "aging" | "stale" | "never" {
  if (!lastSuccessAt) return "never";
  const age = nowMs - Date.parse(lastSuccessAt);
  if (!Number.isFinite(age)) return "never";
  if (age <= 18 * 3_600_000) return "fresh";
  if (age <= 48 * 3_600_000) return "aging";
  return "stale";
}

function freshnessStyles(kind: ReturnType<typeof phaseFreshness>): {
  chip: string;
  border: string;
  label: string;
} {
  if (kind === "fresh") {
    return {
      chip: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      border: "border-emerald-500/25",
      label: "Fresh",
    };
  }
  if (kind === "aging") {
    return {
      chip: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
      border: "border-amber-500/25",
      label: "Aging",
    };
  }
  if (kind === "stale") {
    return {
      chip: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
      border: "border-rose-500/30",
      label: "Stale",
    };
  }
  return {
    chip: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
    border: "border-glass-border/80",
    label: "Never",
  };
}

export function SyncHealthPanel({
  sync,
}: {
  sync: SyncStatusPayload | null;
}) {
  const [showStale, setShowStale] = useState(false);
  // Use payload clock so render stays pure (no Date.now during render).
  const generatedAt = sync?.generatedAt ?? null;
  const parsedNow = generatedAt ? Date.parse(generatedAt) : NaN;
  const nowMs = Number.isFinite(parsedNow) ? parsedNow : 0;
  const phases = sync?.health.phases ?? [];
  const stale = sync?.health.staleWindows ?? [];
  const failed = sync?.health.failedFixtureHints ?? 0;

  const overview = useMemo(() => {
    const kinds = phases.map((p) => phaseFreshness(p.lastSuccessAt, nowMs));
    return {
      fresh: kinds.filter((k) => k === "fresh").length,
      attention: kinds.filter((k) => k === "aging" || k === "stale" || k === "never")
        .length,
      staleWindows: stale.length,
      failed,
    };
  }, [phases, stale, failed, nowMs]);

  return (
    <AdminSection
      title="Sync Health"
      tip={
        <p>
          Last successful SportMonks phases from glpm_daily_sync_windows. Stale
          means a due time passed without the done flag.
        </p>
      }
    >
      <AdminKpiRow
        items={[
          { label: "Fresh phases", value: int(overview.fresh) },
          {
            label: "Need attention",
            value: int(overview.attention),
            tip: <p>Phases that are aging, stale, or never ran.</p>,
          },
          {
            label: "Stale windows",
            value: int(overview.staleWindows),
          },
          {
            label: "Failed hints",
            value: int(overview.failed),
            tip: <p>Sum of failed counts found in phase summary JSON.</p>,
          },
        ]}
      />

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {phases.map((phase) => {
          const copy = PHASE_COPY[phase.phase];
          const kind = phaseFreshness(phase.lastSuccessAt, nowMs);
          const styles = freshnessStyles(kind);
          return (
            <div
              key={phase.phase}
              className={`rounded-xl border bg-surface/30 px-4 py-3 ${styles.border}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-foreground">{copy.label}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {copy.detail}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${styles.chip}`}
                >
                  {styles.label}
                </span>
              </div>
              <p className="mt-3 text-sm font-semibold tabular-nums text-foreground">
                {relativeTime(phase.lastSuccessAt, nowMs)}
              </p>
              <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {phase.lastSuccessAt
                  ? shortDateTime(phase.lastSuccessAt)
                  : "No success recorded"}
                {phase.lastMatchDate
                  ? ` · ${matchdayLabel(phase.lastMatchDate)}`
                  : ""}
              </p>
            </div>
          );
        })}
      </div>

      {stale.length > 0 ? (
        <div className="mt-5 rounded-xl border border-rose-500/25 bg-rose-500/5 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">
                {stale.length} overdue sync window
                {stale.length === 1 ? "" : "s"}
              </p>
              <p className="text-xs text-rose-700/80 dark:text-rose-300/80">
                Due time passed without the phase marked done.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowStale((v) => !v)}
              className="rounded-full border border-rose-500/30 px-3 py-1 text-xs font-semibold text-rose-800 transition hover:bg-rose-500/10 dark:text-rose-200"
            >
              {showStale ? "Hide list" : "Show list"}
            </button>
          </div>
          {showStale ? (
            <ul className="mt-3 space-y-1.5">
              {stale.map((row) => (
                <li
                  key={`${row.match_date}-${row.phase}-${row.dueAt}`}
                  className="flex flex-wrap items-center gap-2 text-sm"
                >
                  <span className="font-medium text-foreground">
                    {matchdayLabel(row.match_date)}
                  </span>
                  <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold capitalize text-rose-800 dark:text-rose-200">
                    {row.phase}
                  </span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    due {shortDateTime(row.dueAt)} ({relativeTime(row.dueAt, nowMs)})
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : (
        <p className="mt-5 text-sm text-emerald-700 dark:text-emerald-300">
          No overdue sync windows right now.
        </p>
      )}
    </AdminSection>
  );
}
