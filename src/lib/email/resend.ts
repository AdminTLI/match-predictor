import { Resend } from "resend";

export const EMAIL_FROM_INFO = "BeyondxG <info@beyondxg.com>";
export const EMAIL_FROM_NOREPLY = "BeyondxG <noreply@beyondxg.com>";
export const EMAIL_REPLY_TO_SUPPORT = "BeyondxG Support <support@beyondxg.com>";
export const EMAIL_FROM_MARKETING = "BeyondxG <marketing@news.beyondxg.com>";

export const EMAIL_TEMPLATE_RECEIPT = "payment-receipt";
export const EMAIL_TEMPLATE_PAYMENT_FAILED = "payment-failed";
export const EMAIL_TEMPLATE_WELCOME = "welcome";
export const EMAIL_TEMPLATE_COMPLETE_REGISTRATION = "complete-registration";
export const EMAIL_TEMPLATE_WAITLIST = "waitlist-confirmation";
export const EMAIL_TEMPLATE_ACCOUNT_EXISTS = "account-exists";
export const EMAIL_TEMPLATE_PASSWORD_RESET = "password-reset";
export const EMAIL_TEMPLATE_PASSWORD_CHANGED = "password-changed";
export const EMAIL_TEMPLATE_SUBSCRIPTION_CONFIRMED = "subscription-confirmed";
export const EMAIL_TEMPLATE_TRIAL_ENDING = "trial-ending";
export const EMAIL_TEMPLATE_ANNUAL_RENEWAL = "annual-renewal";
export const EMAIL_TEMPLATE_PAYMENT_DUE = "payment-due";
export const EMAIL_TEMPLATE_CANCELLATION = "cancellation-confirmed";
export const EMAIL_TEMPLATE_SAVE_OFFER = "save-offer-accepted";
export const EMAIL_TEMPLATE_EMAIL_CHANGE = "confirm-email-change";

export function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  return new Resend(apiKey);
}

export function getMarketingResendClient(): Resend | null {
  const apiKey = process.env.RESEND_MARKETING_API_KEY;
  if (!apiKey) return null;
  return new Resend(apiKey);
}

type TemplateVariables = Record<string, string | number>;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryAfterMs(error: { message?: string } | null): number {
  const match = error?.message?.match(/retry-after[:\s]+(\d+)/i);
  if (!match) return 1000;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) ? Math.max(seconds, 1) * 1000 : 1000;
}

function isRetryable(error: { message?: string; name?: string } | null): boolean {
  const haystack = `${error?.name ?? ""} ${error?.message ?? ""}`.toLowerCase();
  return (
    haystack.includes("429") ||
    haystack.includes("rate") ||
    haystack.includes("500") ||
    haystack.includes("502") ||
    haystack.includes("503") ||
    haystack.includes("504") ||
    haystack.includes("network") ||
    haystack.includes("timeout")
  );
}

export async function sendTemplateEmail(options: {
  to: string;
  template: string;
  variables: TemplateVariables;
  idempotencyKey: string;
  from?: string;
  replyTo?: string;
  unsubscribeUrl?: string;
}): Promise<{ id: string } | null> {
  const resend = getResendClient();
  if (!resend) {
    console.error("[email] RESEND_API_KEY is not configured");
    return null;
  }

  const payload = {
    from: options.from ?? EMAIL_FROM_INFO,
    to: [options.to],
    replyTo: options.replyTo ?? EMAIL_REPLY_TO_SUPPORT,
    template: {
      id: options.template,
      variables: options.variables,
    },
    headers: options.unsubscribeUrl
      ? {
          "List-Unsubscribe": `<${options.unsubscribeUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        }
      : undefined,
  };

  let lastError: { message?: string; name?: string } | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data, error } = await resend.emails.send(payload, {
      idempotencyKey: options.idempotencyKey,
    });
    if (!error && data?.id) {
      console.info("[email] sent", options.template, data.id);
      return { id: data.id };
    }
    lastError = error;
    if (!isRetryable(error) || attempt === 2) break;
    await sleep(retryAfterMs(error) * (attempt + 1));
  }

  console.error("[email] send failed", options.template, lastError?.message ?? "unknown error");
  return null;
}

export function displayName(value: string | null | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : "there";
}

export function formatEurAmount(amountCents: number | null | undefined, currency = "eur"): string {
  if (amountCents == null || !Number.isFinite(amountCents)) return "€0.00";
  const amount = amountCents / 100;
  try {
    return new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).format(amount);
  } catch {
    return `€${amount.toFixed(2)}`;
  }
}
