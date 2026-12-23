/**
 * SportMonks lineup position buckets and formation slot counts.
 */

export type LineupBucket = "GK" | "DEF" | "MID" | "FWD";

export type FormationCounts = {
  formation: string;
  GK: number;
  DEF: number;
  MID: number;
  FWD: number;
};

const GK_IDS = new Set([24]);
const DEF_IDS = new Set([25, 148, 154, 155, 156]);
const MID_IDS = new Set([26, 149, 150, 153, 157, 158]);
const FWD_IDS = new Set([27, 151, 152, 163]);

function norm(value: string | null | undefined): string {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

export function lineupPositionBucket(input: {
  position_id?: number | null;
  position?: { id?: number; name?: string; code?: string } | null;
  player?: { position?: { id?: number; name?: string; code?: string } } | null;
}): LineupBucket | null {
  const id = input.position_id ?? input.position?.id ?? input.player?.position?.id ?? null;
  if (id != null) {
    if (GK_IDS.has(id)) return "GK";
    if (DEF_IDS.has(id)) return "DEF";
    if (MID_IDS.has(id)) return "MID";
    if (FWD_IDS.has(id)) return "FWD";
  }
  const label = norm(
    input.position?.code ??
      input.position?.name ??
      input.player?.position?.code ??
      input.player?.position?.name
  );
  if (!label) return null;
  if (label.includes("goal") || label === "gk" || label === "g") return "GK";
  if (
    label.includes("back") ||
    label.includes("defen") ||
    label === "d" ||
    label === "cb" ||
    label === "lb" ||
    label === "rb"
  ) {
    return "DEF";
  }
  if (label.includes("mid") || label === "m" || label === "cm" || label === "dm" || label === "am") {
    return "MID";
  }
  if (
    label.includes("attack") ||
    label.includes("forward") ||
    label.includes("striker") ||
    label.includes("wing") ||
    label === "f" ||
    label === "st"
  ) {
    return "FWD";
  }
  return null;
}

export function parseFormationCounts(formation: string | null | undefined): FormationCounts | null {
  const raw = String(formation ?? "").trim();
  const parts = raw.split(/[-:]/).map((p) => Number(p.trim()));
  if (parts.length < 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  const GK = 1;
  const DEF = parts[0]!;
  const FWD = parts[parts.length - 1]!;
  const MID = parts.slice(1, -1).reduce((sum, n) => sum + n, 0);
  if (GK + DEF + MID + FWD !== 11) return null;
  return { formation: raw, GK, DEF, MID, FWD };
}

export function defaultFormationCounts(): FormationCounts {
  return { formation: "4-3-3", GK: 1, DEF: 4, MID: 3, FWD: 3 };
}
