/**
 * Allow only same-origin relative paths for post-login redirects.
 * Blocks open redirects via //evil, https://evil, backslashes, and control chars.
 */
export function safeInternalPath(
  candidate: string | null | undefined,
  fallback = "/home"
): string {
  if (typeof candidate !== "string") return fallback;

  const value = candidate.trim();
  if (!value.startsWith("/")) return fallback;
  if (value.startsWith("//")) return fallback;
  if (value.includes("://")) return fallback;
  if (value.includes("\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;

  return value;
}
