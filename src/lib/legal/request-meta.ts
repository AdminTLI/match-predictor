export function clientIpFromHeaders(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 128);
  }
  const realIp = headers.get("x-real-ip")?.trim();
  return realIp ? realIp.slice(0, 128) : null;
}

export function userAgentFromHeaders(headers: Headers): string | null {
  const value = headers.get("user-agent")?.trim();
  return value ? value.slice(0, 512) : null;
}
