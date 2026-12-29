import type { SupabaseClient } from "@supabase/supabase-js";
import { getStripe } from "@/lib/billing/stripe";

export type BillingCustomerRecord = {
  user_id: string;
  stripe_customer_id: string | null;
  email: string | null;
  intro_offer_used: boolean;
  intro_started_at: string | null;
  intro_ends_at: string | null;
  trial_welcome_seen_at: string | null;
  launch_trial_granted_at: string | null;
  post_trial_discount_used_at: string | null;
  save_offer_used_at: string | null;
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
      "user_id,stripe_customer_id,email,intro_offer_used,intro_started_at,intro_ends_at,trial_welcome_seen_at,launch_trial_granted_at,post_trial_discount_used_at,save_offer_used_at"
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
    startedAt?: string;
    launchTrial?: boolean;
  }
): Promise<void> {
  const existing = await getBillingCustomer(client, input.userId);
  if (!input.launchTrial && (existing?.intro_started_at || existing?.intro_offer_used)) {
    return;
  }
  if (input.launchTrial && existing?.launch_trial_granted_at) {
    return;
  }

  const now = input.startedAt ?? new Date().toISOString();
  const { error } = await db(client).from("billing_customers").upsert(
    {
      user_id: input.userId,
      stripe_customer_id: existing?.stripe_customer_id ?? null,
      email: input.email ?? existing?.email ?? null,
      intro_offer_used: true,
      intro_started_at: now,
      intro_ends_at: input.introEndsAt,
      launch_trial_granted_at: input.launchTrial ? now : existing?.launch_trial_granted_at ?? null,
      trial_welcome_seen_at: input.launchTrial ? null : existing?.trial_welcome_seen_at ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (error) {
    throw new Error(`Failed to start free trial: ${error.message}`);
  }
}

/** Close any remaining free-trial window once a paid plan starts. */
export async function endIntroWindowOnPaidStart(
  client: SupabaseClient,
  userId: string,
  endedAt = new Date().toISOString()
): Promise<void> {
  const { error } = await db(client)
    .from("billing_customers")
    .update({
      intro_ends_at: endedAt,
      updated_at: endedAt,
    })
    .eq("user_id", userId)
    .gt("intro_ends_at", endedAt);
  if (error) {
    throw new Error(`Failed to end intro window: ${error.message}`);
  }
}

export async function markTrialWelcomeSeen(
  client: SupabaseClient,
  userId: string
): Promise<void> {
  const { error } = await db(client)
    .from("billing_customers")
    .update({
      trial_welcome_seen_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);
  if (error) {
    throw new Error(`Failed to save trial notice: ${error.message}`);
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
