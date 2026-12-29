import { NextResponse, type NextRequest } from "next/server";
import { requireSession } from "@/lib/auth/require-session";
import { requireBillingFeature } from "@/lib/billing/require-feature";
import { tryCreateServiceClient } from "@/lib/supabase";

export type PortfolioOwner = {
  userId: string;
  username: string;
  role: string;
  /** Pricing plan from beta_access (`pulse` | `edge` | `oracle`), if set. */
  plan: string | null;
};

export type OwnerOk = { ok: true; owner: PortfolioOwner };
export type OwnerDenied = { ok: false; response: NextResponse };

type BetaLookup = {
  id: string;
  username: string;
  status: string;
  plan: string | null;
};

/**
 * Resolve the signed-in portfolio owner from mp_session only.
 * Never accept client-supplied user ids. Env-only operators without a
 * beta_access row cannot use personal portfolio APIs.
 */
export async function resolvePortfolioOwner(
  request: NextRequest | Request
): Promise<OwnerOk | OwnerDenied> {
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

  const { data, error } = await (client as unknown as {
    from: (table: string) => {
      select: (columns: string) => {
        ilike: (
          column: string,
          value: string
        ) => {
          maybeSingle: () => PromiseLike<{
            data: BetaLookup | null;
            error: { message: string } | null;
          }>;
        };
      };
    };
  })
    .from("beta_access")
    .select("id,username,status,plan")
    .ilike("username", username)
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            "Portfolio requires a provisioned beta account. Env-only operator logins are not supported for personal data.",
        },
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

  const gate = await requireBillingFeature(data.id, auth.session.role, "allowPortfolio");
  if (!gate.ok) return gate;

  return {
    ok: true,
    owner: {
      userId: data.id,
      username: data.username,
      role: auth.session.role,
      plan: data.plan ?? null,
    },
  };
}
