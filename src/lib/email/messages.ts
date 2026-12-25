import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import {
  EMAIL_TEMPLATE_COMPLETE_REGISTRATION,
  EMAIL_TEMPLATE_RECEIPT,
  EMAIL_TEMPLATE_WELCOME,
  displayName,
  formatEurAmount,
  sendTemplateEmail,
} from "@/lib/email/resend";

export async function sendWelcomeEmail(input: {
  email: string;
  name?: string | null;
}): Promise<void> {
  await sendTemplateEmail({
    to: input.email,
    template: EMAIL_TEMPLATE_WELCOME,
    variables: {
      USER_NAME: displayName(input.name),
    },
    idempotencyKey: `welcome/${input.email}`,
  });
}

export async function sendCompleteRegistrationEmail(input: {
  email: string;
  name?: string | null;
  completeUrl: string;
  applicationId: string;
  tokenHash: string;
}): Promise<boolean> {
  const sent = await sendTemplateEmail({
    to: input.email,
    template: EMAIL_TEMPLATE_COMPLETE_REGISTRATION,
    variables: {
      USER_NAME: displayName(input.name),
      COMPLETE_URL: input.completeUrl,
    },
    idempotencyKey: `complete-registration/${input.applicationId}/${input.tokenHash.slice(0, 16)}`,
  });
  return Boolean(sent);
}

async function lookupUserContact(
  client: SupabaseClient,
  userId: string
): Promise<{ email: string; name: string } | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (client as any)
    .from("beta_access")
    .select("email,full_name,username")
    .eq("id", userId)
    .maybeSingle();
  const email = String(data?.email ?? "").trim().toLowerCase();
  if (!email) return null;
  return {
    email,
    name: displayName(data?.full_name || data?.username),
  };
}

export async function sendCheckoutReceipt(input: {
  client: SupabaseClient;
  session: Stripe.Checkout.Session;
  planName: string;
}): Promise<void> {
  const userId = input.session.metadata?.userId;
  const contact = userId ? await lookupUserContact(input.client, userId) : null;
  const email =
    contact?.email ||
    input.session.customer_details?.email ||
    input.session.customer_email ||
    input.session.metadata?.email ||
    null;
  if (!email) {
    console.error("[email] checkout receipt missing recipient", input.session.id);
    return;
  }

  await sendTemplateEmail({
    to: email,
    template: EMAIL_TEMPLATE_RECEIPT,
    variables: {
      USER_NAME: contact?.name ?? "there",
      PLAN_NAME: input.planName,
      AMOUNT: formatEurAmount(input.session.amount_total, input.session.currency ?? "eur"),
      RECEIPT_ID: input.session.id,
    },
    idempotencyKey: `payment-receipt/${input.session.id}`,
  });
}

export async function sendInvoiceReceipt(input: {
  client: SupabaseClient;
  invoice: Stripe.Invoice;
}): Promise<void> {
  if ((input.invoice.amount_paid ?? 0) <= 0) return;

  const customerId =
    typeof input.invoice.customer === "string"
      ? input.invoice.customer
      : input.invoice.customer?.id;
  let userId: string | null = null;
  if (customerId) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (input.client as any)
      .from("billing_customers")
      .select("user_id")
      .eq("stripe_customer_id", customerId)
      .maybeSingle();
    userId = (data?.user_id as string | undefined) ?? null;
  }

  const contact = userId ? await lookupUserContact(input.client, userId) : null;
  const email =
    contact?.email ||
    input.invoice.customer_email ||
    null;
  if (!email) {
    console.error("[email] invoice receipt missing recipient", input.invoice.id);
    return;
  }

  const planName =
    input.invoice.lines?.data?.[0]?.description?.trim() || "BeyondxG subscription";

  await sendTemplateEmail({
    to: email,
    template: EMAIL_TEMPLATE_RECEIPT,
    variables: {
      USER_NAME: contact?.name ?? "there",
      PLAN_NAME: planName,
      AMOUNT: formatEurAmount(input.invoice.amount_paid, input.invoice.currency ?? "eur"),
      RECEIPT_ID: input.invoice.id ?? input.invoice.number ?? "invoice",
    },
    idempotencyKey: `payment-receipt/${input.invoice.id ?? input.invoice.number}`,
  });
}
