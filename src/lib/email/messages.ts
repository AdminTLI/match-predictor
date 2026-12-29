import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { subscriptionPeriodEnd } from "@/lib/billing/stripe-fields";
import { getStripe } from "@/lib/billing/stripe";
import { claimBillingEmail, releaseBillingEmail } from "@/lib/email/billing-log";
import { unsubscribeUrl } from "@/lib/email/unsubscribe";
import {
  EMAIL_TEMPLATE_ACCOUNT_EXISTS,
  EMAIL_TEMPLATE_COMPLETE_REGISTRATION,
  EMAIL_TEMPLATE_PASSWORD_CHANGED,
  EMAIL_TEMPLATE_PASSWORD_RESET,
  EMAIL_TEMPLATE_ANNUAL_RENEWAL,
  EMAIL_TEMPLATE_CANCELLATION,
  EMAIL_TEMPLATE_EMAIL_CHANGE,
  EMAIL_TEMPLATE_PAYMENT_DUE,
  EMAIL_TEMPLATE_PAYMENT_FAILED,
  EMAIL_TEMPLATE_RECEIPT,
  EMAIL_TEMPLATE_SAVE_OFFER,
  EMAIL_TEMPLATE_SUBSCRIPTION_CONFIRMED,
  EMAIL_TEMPLATE_TRIAL_ENDING,
  EMAIL_TEMPLATE_WAITLIST,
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

export async function sendWaitlistConfirmationEmail(input: {
  email: string;
  name?: string | null;
  planName: string;
}): Promise<void> {
  const preferencesUrl = unsubscribeUrl(input.email);
  await sendTemplateEmail({
    to: input.email,
    template: EMAIL_TEMPLATE_WAITLIST,
    variables: {
      USER_NAME: displayName(input.name),
      PLAN_NAME: input.planName,
      PREFERENCES_URL: preferencesUrl ?? "https://www.beyondxg.com/unsubscribe",
    },
    unsubscribeUrl: preferencesUrl ?? undefined,
    idempotencyKey: `waitlist/${input.email}`,
  });
}

export async function sendAccountExistsEmail(input: {
  email: string;
  name?: string | null;
}): Promise<void> {
  await sendTemplateEmail({
    to: input.email,
    template: EMAIL_TEMPLATE_ACCOUNT_EXISTS,
    variables: {
      USER_NAME: displayName(input.name),
    },
    idempotencyKey: `account-exists/${input.email}`,
  });
}

export async function sendPasswordResetEmail(input: {
  email: string;
  name?: string | null;
  resetUrl: string;
  userId: string;
  tokenHash: string;
}): Promise<void> {
  await sendTemplateEmail({
    to: input.email,
    template: EMAIL_TEMPLATE_PASSWORD_RESET,
    variables: {
      USER_NAME: displayName(input.name),
      RESET_URL: input.resetUrl,
    },
    idempotencyKey: `password-reset/${input.userId}/${input.tokenHash.slice(0, 16)}`,
  });
}

export async function sendPasswordChangedEmail(input: {
  email: string;
  name?: string | null;
  userId: string;
}): Promise<void> {
  await sendTemplateEmail({
    to: input.email,
    template: EMAIL_TEMPLATE_PASSWORD_CHANGED,
    variables: {
      USER_NAME: displayName(input.name),
    },
    idempotencyKey: `password-changed/${input.userId}/${Date.now()}`,
  });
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

export function receiptPlanName(description: string | null | undefined): string {
  const raw = description?.trim() || "BeyondxG subscription";
  return raw.replace(/^\d+\s*[x×]\s+/i, "");
}

export function invoiceNumberForReceipt(input: {
  number?: string | null;
  id?: string | null;
}): string {
  return input.number?.trim() || input.id?.trim() || "invoice";
}

async function invoiceNumberFromCheckout(
  session: Stripe.Checkout.Session
): Promise<string> {
  const invoiceRef = session.invoice;
  const invoiceId = typeof invoiceRef === "string" ? invoiceRef : invoiceRef?.id;
  if (!invoiceId) return session.id;
  try {
    const invoice = await getStripe().invoices.retrieve(invoiceId);
    return invoiceNumberForReceipt(invoice);
  } catch {
    return invoiceId;
  }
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

  await sendOnce(input.client, {
    key: `payment-receipt/${input.session.id}`,
    userId: userId ?? null,
    to: email,
    template: EMAIL_TEMPLATE_RECEIPT,
    variables: {
      USER_NAME: contact?.name ?? "there",
      PLAN_NAME: receiptPlanName(input.planName),
      AMOUNT: formatEurAmount(input.session.amount_total, input.session.currency ?? "eur"),
      RECEIPT_ID: input.session.id,
      INVOICE_NUMBER: await invoiceNumberFromCheckout(input.session),
      NEXT_CHARGE: "the next renewal date",
    },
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

  const planName = receiptPlanName(input.invoice.lines?.data?.[0]?.description);

  const nextCharge = formatUnixDate(input.invoice.period_end);
  await sendOnce(input.client, {
    key: `payment-receipt/${input.invoice.id ?? input.invoice.number}`,
    userId,
    to: email,
    template: EMAIL_TEMPLATE_RECEIPT,
    variables: {
      USER_NAME: contact?.name ?? "there",
      PLAN_NAME: planName,
      AMOUNT: formatEurAmount(input.invoice.amount_paid, input.invoice.currency ?? "eur"),
      RECEIPT_ID: input.invoice.id ?? input.invoice.number ?? "invoice",
      INVOICE_NUMBER: invoiceNumberForReceipt(input.invoice),
      NEXT_CHARGE: nextCharge,
    },
  });
}

export async function sendInvoicePaymentFailed(input: {
  client: SupabaseClient;
  invoice: Stripe.Invoice;
}): Promise<void> {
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
  const email = contact?.email || input.invoice.customer_email || null;
  if (!email) {
    console.error("[email] payment failed missing recipient", input.invoice.id);
    return;
  }

  const planName =
    input.invoice.lines?.data?.[0]?.description?.trim() || "BeyondxG subscription";

  await sendOnce(input.client, {
    key: `payment-failed/${input.invoice.id ?? input.invoice.number}`,
    userId,
    to: email,
    template: EMAIL_TEMPLATE_PAYMENT_FAILED,
    variables: {
      USER_NAME: contact?.name ?? "there",
      PLAN_NAME: planName,
      AMOUNT: formatEurAmount(
        input.invoice.amount_due ?? input.invoice.amount_remaining,
        input.invoice.currency ?? "eur"
      ),
    },
  });
}

function formatUnixDate(unix: number | null | undefined): string {
  if (!unix) return "the next renewal date";
  return new Date(unix * 1000).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export async function sendOnce(
  client: SupabaseClient,
  input: {
    key: string;
    userId: string | null;
    to: string;
    template: string;
    variables: Record<string, string>;
  }
): Promise<void> {
  const claim = await claimBillingEmail(client, {
    key: input.key,
    userId: input.userId,
    template: input.template,
  });
  if (claim === "duplicate") return;
  const sent = await sendTemplateEmail({
    to: input.to,
    template: input.template,
    variables: input.variables,
    idempotencyKey: input.key,
  });
  if (!sent) {
    await releaseBillingEmail(client, input.key);
    throw new Error(`email send failed: ${input.template}`);
  }
}

export async function sendSubscriptionConfirmed(input: {
  client: SupabaseClient;
  session: Stripe.Checkout.Session;
  subscription: Stripe.Subscription;
}): Promise<void> {
  const userId = input.session.metadata?.userId ?? null;
  const contact = userId ? await lookupUserContact(input.client, userId) : null;
  const email =
    contact?.email ||
    input.session.customer_details?.email ||
    input.session.customer_email ||
    null;
  if (!email) return;

  const plan = input.session.metadata?.planTier ?? "BeyondxG";
  const interval = input.session.metadata?.billingInterval === "annual" ? "yearly" : "monthly";
  await sendOnce(input.client, {
    key: `subscription-confirmed/${input.subscription.id}`,
    userId,
    to: email,
    template: EMAIL_TEMPLATE_SUBSCRIPTION_CONFIRMED,
    variables: {
      USER_NAME: contact?.name ?? "there",
      PLAN_NAME: plan.charAt(0).toUpperCase() + plan.slice(1),
      AMOUNT: formatEurAmount(input.session.amount_total, input.session.currency ?? "eur"),
      BILLING_INTERVAL: interval,
      NEXT_CHARGE: formatUnixDate(subscriptionPeriodEnd(input.subscription)),
    },
  });
}

export async function sendCancellationEmail(input: {
  client: SupabaseClient;
  userId: string;
  refundCents: number;
}): Promise<void> {
  const contact = await lookupUserContact(input.client, input.userId);
  if (!contact) return;
  const detail =
    input.refundCents > 0
      ? `A refund of ${formatEurAmount(input.refundCents, "eur")} will be returned to your card.`
      : "Access continues until the end of the period you already paid for.";
  await sendOnce(input.client, {
    key: `cancellation/${input.userId}/${Date.now()}`,
    userId: input.userId,
    to: contact.email,
    template: EMAIL_TEMPLATE_CANCELLATION,
    variables: {
      USER_NAME: contact.name,
      PLAN_NAME: "BeyondxG subscription",
      NEXT_CHARGE: detail,
    },
  });
}

export async function sendSaveOfferAccepted(input: {
  client: SupabaseClient;
  userId: string;
}): Promise<void> {
  const contact = await lookupUserContact(input.client, input.userId);
  if (!contact) return;
  await sendOnce(input.client, {
    key: `save-offer/${input.userId}`,
    userId: input.userId,
    to: contact.email,
    template: EMAIL_TEMPLATE_SAVE_OFFER,
    variables: {
      USER_NAME: contact.name,
      OFFER_LINE:
        "Your subscription stays active. The 25% discount is applied to the next charges described on the billing page.",
    },
  });
}

export async function sendEmailChangeConfirmation(input: {
  email: string;
  name?: string | null;
  confirmUrl: string;
  userId: string;
  tokenHash: string;
}): Promise<boolean> {
  const sent = await sendTemplateEmail({
    to: input.email,
    template: EMAIL_TEMPLATE_EMAIL_CHANGE,
    variables: {
      USER_NAME: displayName(input.name),
      CONFIRM_URL: input.confirmUrl,
    },
    idempotencyKey: `email-change/${input.userId}/${input.tokenHash.slice(0, 16)}`,
  });
  return Boolean(sent);
}

export {
  EMAIL_TEMPLATE_ANNUAL_RENEWAL,
  EMAIL_TEMPLATE_PAYMENT_DUE,
  EMAIL_TEMPLATE_TRIAL_ENDING,
  formatUnixDate,
  lookupUserContact,
};
