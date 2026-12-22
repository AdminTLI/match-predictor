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
    detail:
      "Ingest yesterday + today fixtures, open the matchday window, and pull SportMonks team xG for finished matches in the last 24 hours.",
  },
  {
    id: "gha-auto",
    label: "Matchday auto phases",
    schedule: "*/15 8-23 * * * and :00/:15/:30/:45 0-2 UTC",
    source: "github_actions",
    detail:
      "Dispatches lineup / results / refresh from glpm_daily_sync_windows dues. Night refresh retrains every product league on the full season tables, overlays stored xG from SportMonks plus manual imports (xGscore / FootyStats / Understat), and re-fetches SportMonks xG for today and yesterday.",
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
