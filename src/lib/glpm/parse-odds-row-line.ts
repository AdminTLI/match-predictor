/**
 * Parse the numeric line from a Value Opportunities / odds snapshot row id.
 *
 * Examples:
 * - ou-over-1.5 → 1.5
 * - ou-under-2.5 → 2.5
 * - ah-home--0.5 → -0.5
 * - eh--1-h → -1
 * - eh-1-a → 1
 * - 1x2-home → null
 */
export function parseLineFromRowId(rowId: string): number | null {
  // eh--1-h / eh-1-a
  const eh = rowId.match(/^eh-(-?\d+(?:\.\d+)?)-[hda]$/);
  if (eh) {
    const n = Number(eh[1]);
    return Number.isFinite(n) ? n : null;
  }
  // ah-home--0.5 (double hyphen = negative line)
  const neg = rowId.match(/--(\d+(?:\.\d+)?)$/);
  if (neg) {
    const n = -Number(neg[1]);
    return Number.isFinite(n) ? n : null;
  }
  // ou-over-2.5 / ah-away-0.5 / tt-home-over-1.5
  const pos = rowId.match(/-(\d+(?:\.\d+)?)(?:-[hda])?$/);
  if (!pos) return null;
  const n = Number(pos[1]);
  return Number.isFinite(n) ? n : null;
}
