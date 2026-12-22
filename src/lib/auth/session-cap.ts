export const MAX_CONCURRENT_SESSIONS = 2;

export type SessionCapRow = {
  id: string;
  created_at: string;
};

/** Oldest sessions that must be revoked before a new login can stay within the cap. */
export function sessionIdsToRevokeForCap(
  active: SessionCapRow[],
  max = MAX_CONCURRENT_SESSIONS
): string[] {
  if (active.length < max) return [];
  const sorted = [...active].sort((a, b) => {
    const byTime = a.created_at.localeCompare(b.created_at);
    return byTime !== 0 ? byTime : a.id.localeCompare(b.id);
  });
  const overflow = active.length - max + 1;
  return sorted.slice(0, overflow).map((row) => row.id);
}
