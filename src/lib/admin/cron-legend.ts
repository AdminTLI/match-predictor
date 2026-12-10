/** Static schedule metadata for the Ops dashboard (UTC). */
export type CronLegendItem = {
  id: string;
  label: string;
  schedule: string;
  source: "github_actions" | "vercel" | "supabase";
  detail: string;
};

export const SPORTMONKS_CRON_LEGEND: readonly CronLegendItem[] = [
  {
    id: "gha-morning",
    label: "Daily sync morning",
    schedule: "30 3 * * *",
    source: "github_actions",
    detail: "Ingest yesterday + today fixtures and open the matchday window.",
  },
  {
    id: "gha-auto",
    label: "Matchday auto phases",
    schedule: "*/15 8-23 * * * and :00/:15/:30/:45 0-2 UTC",
    source: "github_actions",
    detail:
      "Dispatches lineup / results / refresh from glpm_daily_sync_windows dues.",
  },
  {
    id: "vercel-schedules",
    label: "Weekly schedule refresh",
    schedule: "0 4 * * 1",
    source: "vercel",
    detail: "Wider past/future fixture sync for all tracked seasons.",
  },
  {
    id: "vercel-standings",
    label: "Daily standings",
    schedule: "30 4 * * *",
    source: "vercel",
    detail: "Recompute standings from finished glpm_matches scores.",
  },
  {
    id: "supabase-livescores",
    label: "Livescores poll",
    schedule: "Every ~30s in Europe/Berlin windows",
    source: "supabase",
    detail: "Live score board refresh during match windows.",
  },
] as const;
