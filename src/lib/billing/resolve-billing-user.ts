import { NextResponse, type NextRequest } from "next/server";
import { requireSession } from "@/lib/auth/require-session";
import { tryCreateServiceClient } from "@/lib/supabase";

export type BillingUser = {
  userId: string;
  username: string;
  email: string;
  role: string;
};

export type BillingUserOk = { ok: true; user: BillingUser };
export type BillingUserDenied = { ok: false; response: NextResponse };

/**
 * Resolve the signed-in beta_access user for billing APIs.
 * Never accept client-supplied user ids.
 */
export async function resolveBillingUser(
  request: NextRequest | Request
): Promise<BillingUserOk | BillingUserDenied> {
  const auth = await requireSession(request);
  if (!auth.ok) return auth;

  const client = tryCreateServiceClient();
  if (!client) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Database is not configured." },
        { status: 503 }
      ),
    };
  }

  const username = auth.session.sub.trim();
  if (!username) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (client as any)
    .from("beta_access")
    .select("id,username,email,status,role,source")
    .ilike("username", username)
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Billing requires a provisioned account." },
        { status: 403 }
      ),
    };
  }

  if (data.status !== "accepted") {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  return {
    ok: true,
    user: {
      userId: data.id as string,
      username: data.username as string,
      email: String(data.email ?? "").trim().toLowerCase(),
      role: auth.session.role,
    },
  };
}
