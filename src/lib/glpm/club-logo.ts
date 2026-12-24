import { resolveTeamLogo } from "@/lib/data/team-logos";

export function imagePathFromPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const path = (payload as { image_path?: unknown }).image_path;
  return typeof path === "string" && path.trim() ? path.trim() : null;
}

/**
 * Name-safe club crest. Sportmonks ids collide with local logo ids, so resolve by name.
 */
export function resolveClubLogo(name: string, payload?: unknown): string {
  const local = resolveTeamLogo({ id: 0, name });
  if (local) return local;
  return imagePathFromPayload(payload) ?? "";
}
