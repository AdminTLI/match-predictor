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
import type { SyncStatusPayload, SyncWindowRow } from "@/lib/admin/sync-status";

type PhaseId = "lineup" | "results" | "refresh";

type PhaseState = "done" | "pending" | "overdue" | "idle";

function phaseState(
  window: SyncWindowRow,
  phase: PhaseId,
  nowIso: string
): PhaseState {
  if (window.empty_matchday) return "idle";
  const done =
    phase === "lineup"
      ? window.lineup_done
      : phase === "results"
        ? window.results_done
        : window.refresh_done;
  if (done) return "done";
  const due =
    phase === "lineup"
      ? window.lineup_due_at
      : phase === "results"
        ? window.results_due_at
        : window.refresh_due_at;
  if (phase === "refresh" && !window.results_done) return "pending";
  if (due && due < nowIso) return "overdue";
  return "pending";
}

function phaseChipClass(state: PhaseState): string {
  if (state === "done") {
    return "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200";
  }
  if (state === "overdue") {
    return "bg-rose-500/15 text-rose-800 dark:text-rose-200";
  }
  if (state === "pending") {
    return "bg-amber-500/15 text-amber-800 dark:text-amber-200";
  }
  return "bg-slate-500/10 text-slate-500 dark:text-slate-400";
}

function phaseLabel(state: PhaseState): string {
  if (state === "done") return "Done";
  if (state === "overdue") return "Overdue";
  if (state === "pending") return "Pending";
  return "n/a";
}

function phaseStates(
  window: SyncWindowRow,
  nowIso: string
): PhaseState[] {
  return (["lineup", "results", "refresh"] as PhaseId[]).map((p) =>
    phaseState(window, p, nowIso)
  );
}

function segmentClass(state: PhaseState): string {
  if (state === "done") return "bg-emerald-500/85";
  if (state === "overdue") return "bg-rose-500/75";
  if (state === "pending") return "bg-amber-500/55";
  return "bg-slate-500/25";
}

function isToday(matchDate: string, now = new Date()): boolean {
  return matchDate === now.toISOString().slice(0, 10);
}

export function CollectionSchedulePanel({
  sync,
}: {
  sync: SyncStatusPayload | null;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "active" | "overdue">("all");
  // Prefer payload clock so render stays pure (no Date.now / new Date).
  const nowIso = sync?.generatedAt ?? "1970-01-01T00:00:00.000Z";
  const nowMs = Date.parse(nowIso);

  const windows = useMemo(() => {
    const rows = [...(sync?.windows ?? [])].sort((a, b) =>
      a.match_date.localeCompare(b.match_date)
    );
    return rows;
  }, [sync?.windows]);

  const visible = useMemo(() => {
    return windows.filter((w) => {
      if (filter === "all") return true;
      const lineup = phaseState(w, "lineup", nowIso);
      const results = phaseState(w, "results", nowIso);
      const refresh = phaseState(w, "refresh", nowIso);
      const overdue =
        lineup === "overdue" || results === "overdue" || refresh === "overdue";
      if (filter === "overdue") return overdue;
      // Active: has fixtures and not fully done
      if (w.empty_matchday) return false;
      return !(
        lineup === "done" &&
        results === "done" &&
        refresh === "done"
      );
    });
  }, [windows, filter, nowIso]);

  const kpis = useMemo(() => {
    let complete = 0;
    let overdue = 0;
    let empty = 0;
    let fixtures = 0;
    for (const w of windows) {
      if (w.empty_matchday) {
        empty += 1;
        continue;
      }
      fixtures += w.fixture_ids?.length ?? 0;
      const states = (["lineup", "results", "refresh"] as PhaseId[]).map((p) =>
        phaseState(w, p, nowIso)
      );
      if (states.every((s) => s === "done")) complete += 1;
      if (states.some((s) => s === "overdue")) overdue += 1;
    }
    return {
      matchdays: windows.length,
      complete,
      overdue,
      empty,
      fixtures,
    };
  }, [windows, nowIso]);

  return (
    <AdminSection
      title="Collection Schedule"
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
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div
          className="flex rounded-full border border-glass-border p-0.5"
          role="group"
          aria-label="Collection schedule filter"
        >
          {(
            [
              { id: "all" as const, label: "All" },
              { id: "active" as const, label: "In progress" },
              { id: "overdue" as const, label: "Overdue" },
            ] as const
          ).map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-slate-500 hover:text-foreground dark:text-slate-400"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <AdminKpiRow
        items={[
          { label: "Matchdays", value: int(kpis.matchdays) },
          { label: "Complete", value: int(kpis.complete) },
          { label: "Overdue", value: int(kpis.overdue) },
          { label: "Empty days", value: int(kpis.empty) },
          { label: "Fixtures in window", value: int(kpis.fixtures) },
        ]}
      />

      {!visible.length ? (
        <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
          No matchdays in this filter.
        </p>
      ) : (
        <ul className="mt-6 space-y-2">
          {visible.map((w) => {
            const open = expanded === w.match_date;
            const states = phaseStates(w, nowIso);
            const fixtureCount = w.empty_matchday
              ? 0
              : (w.fixture_ids?.length ?? 0);
            const phases: Array<{ id: PhaseId; label: string }> = [
              { id: "lineup", label: "Lineup" },
              { id: "results", label: "Results" },
              { id: "refresh", label: "Refresh" },
            ];
            const today = isToday(w.match_date);

            return (
              <li
                key={w.match_date}
                className={`rounded-xl border bg-surface/30 ${
                  today
                    ? "border-primary/40"
                    : "border-glass-border/80"
                }`}
              >
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() =>
                    setExpanded(open ? null : w.match_date)
                  }
                  className="flex w-full flex-col gap-3 px-4 py-3 text-left transition hover:bg-surface/50 sm:flex-row sm:items-center sm:gap-4"
                >
                  <div className="min-w-[9.5rem]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {matchdayLabel(w.match_date)}
                      </span>
                      {today ? (
                        <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
                          Today
                        </span>
                      ) : null}
                      {w.empty_matchday ? (
                        <span className="rounded-full bg-slate-500/10 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                          Empty
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {w.empty_matchday
                        ? "No fixtures"
                        : `${int(fixtureCount)} fixture${fixtureCount === 1 ? "" : "s"}`}
                    </p>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="mb-2 flex h-1.5 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/80">
                      {states.map((state, idx) => (
                        <div
                          key={phases[idx].id}
                          className={`h-full flex-1 ${segmentClass(state)} ${
                            idx > 0 ? "border-l border-background/40" : ""
                          }`}
                          title={`${phases[idx].label}: ${phaseLabel(state)}`}
                        />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {phases.map((phase, idx) => {
                        const state = states[idx];
                        return (
                          <span
                            key={phase.id}
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${phaseChipClass(state)}`}
                          >
                            {phase.label}: {phaseLabel(state)}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <span className="hidden text-slate-400 sm:inline" aria-hidden>
                    {open ? "▾" : "▸"}
                  </span>
                </button>

                {open ? (
                  <div className="border-t border-glass-border/70 px-4 py-3">
                    <dl className="grid gap-3 sm:grid-cols-3">
                      {(
                        [
                          {
                            label: "Lineup due",
                            at: w.lineup_due_at,
                            done: w.lineup_done,
                          },
                          {
                            label: "Results due",
                            at: w.results_due_at,
                            done: w.results_done,
                          },
                          {
                            label: "Refresh due",
                            at: w.refresh_due_at,
                            done: w.refresh_done,
                          },
                        ] as const
                      ).map((item) => (
                        <div key={item.label}>
                          <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            {item.label}
                          </dt>
                          <dd className="mt-1 text-sm tabular-nums text-foreground">
                            {shortDateTime(item.at)}
                          </dd>
                          <dd className="text-xs text-slate-500 dark:text-slate-400">
                            {item.at
                              ? relativeTime(item.at, nowMs)
                              : "No due time"}
                            {item.done ? " · done" : ""}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    {(w.first_kickoff_at || w.last_kickoff_at) && (
                      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                        Kickoffs{" "}
                        {shortDateTime(w.first_kickoff_at)}
                        {w.last_kickoff_at &&
                        w.last_kickoff_at !== w.first_kickoff_at
                          ? ` - ${shortDateTime(w.last_kickoff_at)}`
                          : ""}
                        {w.lineup_confirmed_count > 0
                          ? ` · ${int(w.lineup_confirmed_count)} lineups confirmed`
                          : ""}
                      </p>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </AdminSection>
  );
}
