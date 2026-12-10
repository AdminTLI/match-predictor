"use client";

import type { AdminReliabilityMin } from "@/lib/admin/reliability-lane";
import { ADMIN_RELIABILITY_LANES } from "@/lib/admin/reliability-lane";

export function LaneToggle({
  value,
  onChange,
}: {
  value: AdminReliabilityMin;
  onChange: (next: AdminReliabilityMin) => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-x-4 gap-y-2"
      role="group"
      aria-label="Reliability lane"
    >
      <span className="text-sm text-slate-500 dark:text-slate-400">
        OVR ≥ 70 · Reliability
      </span>
      <div className="flex gap-3">
        {ADMIN_RELIABILITY_LANES.map((lane) => {
          const active = value === lane;
          return (
            <button
              key={lane}
              type="button"
              onClick={() => onChange(lane)}
              className={
                active
                  ? "text-sm font-semibold text-foreground underline underline-offset-4"
                  : "text-sm font-semibold text-slate-500 transition hover:text-foreground dark:text-slate-400"
              }
              aria-pressed={active}
            >
              ≥ {lane}
            </button>
          );
        })}
      </div>
    </div>
  );
}
