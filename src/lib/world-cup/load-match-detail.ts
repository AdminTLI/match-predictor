import fs from "node:fs";
import {
  buildTournamentMatchDetail,
  type TournamentMatchDetail,
} from "@/lib/world-cup/opta-match-detail";
import type { ParsedOptaFixture } from "@/lib/world-cup/opta-player-stats-parser";

/** Read the saved Opta match page and build what the finished-match view shows. */
export function loadTournamentMatchDetail(
  parsed: ParsedOptaFixture,
  matchPagePath: string | null | undefined
): TournamentMatchDetail | null {
  if (!matchPagePath || !fs.existsSync(matchPagePath)) return null;
  return buildTournamentMatchDetail(parsed, fs.readFileSync(matchPagePath, "utf8"));
}
