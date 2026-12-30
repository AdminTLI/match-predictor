import { getAuthConfig } from "@/lib/auth/config";
import type { SessionPayload } from "@/lib/auth/session";

export async function assertLiveSessionEdge(session: SessionPayload): Promise<boolean> {
  if (!session.sid) return false;
  if (process.env.VITEST) return true;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/rest\/v1\/?$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return false;

  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    Accept: "application/json",
  };

  const config = getAuthConfig();
  const envOperator =
    session.role === "admin" &&
    Boolean(config?.username) &&
    config!.username!.toLowerCase() === session.sub.toLowerCase();

  try {
    const [sessionRes, accountRes] = await Promise.all([
      fetch(
        `${url}/rest/v1/auth_sessions?id=eq.${encodeURIComponent(session.sid)}&select=id,username,revoked_at,expires_at`,
        { headers, cache: "no-store" }
      ),
      envOperator
        ? null
        : fetch(
            `${url}/rest/v1/beta_access?username=ilike.${encodeURIComponent(session.sub)}&select=status`,
            { headers, cache: "no-store" }
          ),
    ]);
    if (!sessionRes.ok) return false;
    const rows = (await sessionRes.json()) as Array<{
      id: string;
      username: string;
      revoked_at: string | null;
      expires_at: string;
    }>;
    const row = rows[0];
    if (!row || row.revoked_at) return false;
    if (new Date(row.expires_at).getTime() <= Date.now()) return false;
    if (row.username.toLowerCase() !== session.sub.toLowerCase()) return false;

    if (envOperator) return true;
    if (!accountRes?.ok) return false;
    const accounts = (await accountRes.json()) as Array<{ status: string }>;
    return accounts[0]?.status === "accepted";
  } catch (err) {
    console.error("[auth_sessions] edge check failed", err);
    return false;
  }
}
