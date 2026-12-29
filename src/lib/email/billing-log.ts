import type { SupabaseClient } from "@supabase/supabase-js";

export async function claimBillingEmail(
  client: SupabaseClient,
  input: { key: string; userId: string | null; template: string }
): Promise<"send" | "duplicate"> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (client as any).from("billing_email_log").insert({
    idempotency_key: input.key,
    user_id: input.userId,
    template: input.template,
    sent_at: new Date().toISOString(),
  });
  if (!error) return "send";
  if (error.code === "23505") return "duplicate";
  throw new Error(`billing email log failed: ${error.message}`);
}

export async function releaseBillingEmail(
  client: SupabaseClient,
  key: string
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (client as any).from("billing_email_log").delete().eq("idempotency_key", key);
}
