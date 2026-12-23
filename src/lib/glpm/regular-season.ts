/**
 * Club league Predict, standings graphs, and lineup history use Regular Season only.
 * Unknown stage stays in-scope so pre-backfill rows keep working.
 */

export type MatchStageFields = {
  stage_name?: string | null;
  stage_type?: string | null;
  payload?: unknown;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readName(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  const rec = asRecord(value);
  if (!rec) return null;
  if (typeof rec.name === "string" && rec.name.trim()) return rec.name.trim();
  return null;
}

export function stageFromMatch(row: MatchStageFields): {
  name: string | null;
  type: string | null;
} {
  const payload = asRecord(row.payload);
  const payloadStage = payload ? asRecord(payload.stage) : null;
  const name =
    (row.stage_name && row.stage_name.trim()) ||
    (payloadStage ? readName(payloadStage.name ?? payloadStage) : null);
  const type =
    (row.stage_type && row.stage_type.trim()) ||
    (payloadStage ? readName(payloadStage.type ?? payloadStage.developer_name) : null);
  return { name: name ?? null, type: type ?? null };
}

export function isPlayoffStageName(name: string | null | undefined): boolean {
  if (!name) return false;
  return /play[-\s]?off/i.test(name);
}

export function isRegularSeasonStage(
  name: string | null | undefined,
  type?: string | null
): boolean {
  const stageName = (name ?? "").trim();
  const stageType = (type ?? "").trim();
  if (!stageName && !stageType) return true;
  if (isPlayoffStageName(stageName) || isPlayoffStageName(stageType)) return false;
  if (!stageName) return true;
  return /regular\s*season/i.test(stageName);
}

export function isRegularSeasonMatch(row: MatchStageFields): boolean {
  const stage = stageFromMatch(row);
  return isRegularSeasonStage(stage.name, stage.type);
}

export function filterRegularSeasonMatches<T extends MatchStageFields>(rows: T[]): T[] {
  return rows.filter((row) => isRegularSeasonMatch(row));
}
