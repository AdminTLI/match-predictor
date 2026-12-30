/**
 * Key part for `unstable_cache` that changes every `seconds`.
 *
 * `revalidate` alone serves an expired entry once more while it refreshes, so
 * a page nobody opened for days would first show days-old data. With this in
 * the key, an entry is never served past the limit.
 */
export function cacheAgeLimitKey(seconds: number, now = Date.now()): string {
  return `${seconds}:${Math.floor(now / 1000 / seconds)}`;
}
