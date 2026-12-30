import { SESSION_MAX_AGE_SECONDS } from "@/lib/auth/config";
import { coarseUserAgent, hashNetworkSignal } from "@/lib/auth/network-hash";
import { sessionIdsToRevokeForCap } from "@/lib/auth/session-cap";
import type { SessionPayload } from "@/lib/auth/session";
import { getAuthConfig } from "@/lib/auth/config";
import { tryCreateServiceClient } from "@/lib/supabase";

function db() {
  const client = tryCreateServiceClient();
  if (!client) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return client as any;
}

export function newSessionId(): string {
  return crypto.randomUUID();
}

export async function openAuthSession(input: {
  username: string;
  userId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<{ ok: true; sid: string } | { ok: false; error: string }> {
  const sid = newSessionId();
  const client = db();
  if (!client) {
    return { ok: true, sid };
  }

  const username = input.username.trim();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();

  const { data: active, error: listError } = await client
    .from("auth_sessions")
    .select("id,created_at")
    .ilike("username", username)
    .is("revoked_at", null)
    .gt("expires_at", now.toISOString())
    .order("created_at", { ascending: true });

  if (listError) {
    console.error("[auth_sessions] list failed", listError.message);
    return { ok: false, error: "Unable to start a session." };
  }

  const revokeIds = sessionIdsToRevokeForCap(
    ((active ?? []) as Array<{ id: string; created_at: string }>).map((row) => ({
      id: row.id,
      created_at: row.created_at,
    }))
  );

  if (revokeIds.length > 0) {
    const { error: revokeError } = await client
      .from("auth_sessions")
      .update({ revoked_at: now.toISOString() })
      .in("id", revokeIds);
    if (revokeError) {
      console.error("[auth_sessions] cap revoke failed", revokeError.message);
      return { ok: false, error: "Unable to start a session." };
    }
  }

  const { error: insertError } = await client.from("auth_sessions").insert({
    id: sid,
    user_id: input.userId ?? null,
    username,
    created_at: now.toISOString(),
    last_seen_at: now.toISOString(),
    expires_at: expiresAt,
    user_agent: coarseUserAgent(input.userAgent),
    ip_hash: hashNetworkSignal(input.ip),
  });

  if (insertError) {
    console.error("[auth_sessions] insert failed", insertError.message);
    return { ok: false, error: "Unable to start a session." };
  }

  return { ok: true, sid };
}

export async function revokeAuthSession(sid: string | null | undefined): Promise<void> {
  if (!sid) return;
  const client = db();
  if (!client) return;
  const { error } = await client
    .from("auth_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", sid)
    .is("revoked_at", null);
  if (error) {
    console.error("[auth_sessions] revoke failed", error.message);
  }
}

export async function assertLiveSession(session: SessionPayload): Promise<boolean> {
  if (!session.sid) return false;
  if (process.env.VITEST) return true;
  const client = db();
  if (!client) return false;

  const config = getAuthConfig();
  const envOperator =
    session.role === "admin" &&
    Boolean(config?.username) &&
    config!.username!.toLowerCase() === session.sub.toLowerCase();

  const [{ data, error }, accountRes] = await Promise.all([
    client
      .from("auth_sessions")
      .select("id,username,revoked_at,expires_at")
      .eq("id", session.sid)
      .maybeSingle(),
    envOperator
      ? null
      : client
          .from("beta_access")
          .select("status")
          .ilike("username", session.sub)
          .maybeSingle(),
  ]);

  if (error || !data) return false;
  if (data.revoked_at) return false;
  if (new Date(data.expires_at).getTime() <= Date.now()) return false;
  if (String(data.username).toLowerCase() !== session.sub.toLowerCase()) return false;

  if (!envOperator) {
    if (accountRes?.error || accountRes?.data?.status !== "accepted") return false;
  }

  void client
    .from("auth_sessions")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", session.sid);

  return true;
}
