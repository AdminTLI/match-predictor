import { HomeLiveScoresPanel } from "@/components/glpm/HomeLiveScoresPanel";
import { tryCreateServiceClient } from "@/lib/supabase";
import { emptyLiveScoresBoard, loadLiveScoresBoard } from "@/lib/glpm/live-scores/load";
import { redactPublicLiveScoresBoard } from "@/lib/glpm/redact-public-board";

/**
 * Isolated async boundary so live-score enrichment await graphs do not share
 * a visitAsyncNode traversal with the rest of /home (Next.js dev stack overflow).
 */
export async function HomeLiveScoresSection({
  variant = "app",
}: {
  variant?: "app" | "marketing";
} = {}) {
  const client = tryCreateServiceClient();
  let board = emptyLiveScoresBoard();
  try {
    if (client) {
      board = await loadLiveScoresBoard(client);
    }
  } catch (error) {
    console.warn("[home] live scores load failed", error);
  }
  if (variant === "marketing") {
    board = redactPublicLiveScoresBoard(board);
  }
  return <HomeLiveScoresPanel board={board} variant={variant} />;
}

export function HomeLiveScoresFallback() {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading live scores">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="h-14 animate-pulse rounded-xl border border-glass-border bg-slate-100/80 dark:bg-slate-900/50"
        />
      ))}
    </div>
  );
}
