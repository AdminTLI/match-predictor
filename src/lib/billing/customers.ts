import type { SupabaseClient } from "@supabase/supabase-js";
import { getStripe } from "@/lib/billing/stripe";

export type BillingCustomerRecord = {
  user_id: string;
  stripe_customer_id: string | null;
  email: string | null;
  intro_offer_used: boolean;
  intro_started_at: string | null;
  intro_ends_at: string | null;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function db(client: SupabaseClient): any {
  return client;
}

export async function getBillingCustomer(
  client: SupabaseClient,
  userId: string
): Promise<BillingCustomerRecord | null> {
  const { data, error } = await db(client)
    .from("billing_customers")
    .select(
      "user_id,stripe_customer_id,email,intro_offer_used,intro_started_at,intro_ends_at"
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    console.error("[billing] get customer failed", error.message);
    return null;
  }
  return data as BillingCustomerRecord | null;
}

/** Reuse or create a Stripe Customer linked to beta_access user id. */
export async function ensureStripeCustomer(
  client: SupabaseClient,
  input: { userId: string; email: string; username: string }
): Promise<{ stripeCustomerId: string }> {
  const existing = await getBillingCustomer(client, input.userId);
  if (existing?.stripe_customer_id) {
    return { stripeCustomerId: existing.stripe_customer_id };
  }

  const stripe = getStripe();
  const customer = await stripe.customers.create({
    email: input.email || undefined,
    name: input.username || undefined,
    metadata: { userId: input.userId },
  });

  const { error } = await db(client).from("billing_customers").upsert(
    {
      user_id: input.userId,
      stripe_customer_id: customer.id,
      email: input.email || existing?.email || null,
      intro_offer_used: existing?.intro_offer_used ?? false,
      intro_started_at: existing?.intro_started_at ?? null,
      intro_ends_at: existing?.intro_ends_at ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (error) {
    throw new Error(`Failed to persist billing customer: ${error.message}`);
  }

  return { stripeCustomerId: customer.id };
}

export async function startFreeTrial(
  client: SupabaseClient,
  input: {
    userId: string;
    email: string | null;
    introEndsAt: string;
  }
): Promise<void> {
  const existing = await getBillingCustomer(client, input.userId);
  if (existing?.intro_started_at || existing?.intro_offer_used) {
    return;
  }

  const now = new Date().toISOString();
  const { error } = await db(client).from("billing_customers").upsert(
    {
      user_id: input.userId,
      stripe_customer_id: existing?.stripe_customer_id ?? null,
      email: input.email ?? existing?.email ?? null,
      intro_offer_used: true,
      intro_started_at: now,
      intro_ends_at: input.introEndsAt,
      updated_at: now,
    },
    { onConflict: "user_id" }
  );
  if (error) {
    throw new Error(`Failed to start free trial: ${error.message}`);
  }
}

export async function activateIntroWindow(
  client: SupabaseClient,
  input: {
    userId: string;
    stripeCustomerId: string;
    email: string | null;
    introEndsAt: string;
  }
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await db(client).from("billing_customers").upsert(
    {
      user_id: input.userId,
      stripe_customer_id: input.stripeCustomerId,
      email: input.email,
      intro_offer_used: true,
      intro_started_at: now,
      intro_ends_at: input.introEndsAt,
      updated_at: now,
    },
    { onConflict: "user_id" }
  );
  if (error) {
    throw new Error(`Failed to activate intro: ${error.message}`);
  }
}
