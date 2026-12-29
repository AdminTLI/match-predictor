import type { SupabaseClient } from "@supabase/supabase-js";
import { PAYMENT_GRACE_HOURS, isBetaProductAccessOpen } from "@/lib/billing/config";
import { annualReminderDays, daysRemaining, trialReminderDays } from "@/lib/billing/reminder-windows";
import { getPricingPlan } from "@/lib/marketing/pricing";
import {
  EMAIL_TEMPLATE_ANNUAL_RENEWAL,
  EMAIL_TEMPLATE_PAYMENT_DUE,
  EMAIL_TEMPLATE_TRIAL_ENDING,
  formatUnixDate,
  lookupUserContact,
  sendOnce,
} from "@/lib/email/messages";
import { formatEurAmount } from "@/lib/email/resend";

async function reminderRecipient(
  client: SupabaseClient,
  userId: string
): Promise<{ email: string; name: string } | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (client as any)
    .from("beta_access")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (data?.role === "admin") return null;
  return lookupUserContact(client, userId);
}

async function hasLiveSubscription(client: SupabaseClient, userId: string): Promise<boolean> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (client as any)
    .from("billing_subscriptions")
    .select("id")
    .eq("user_id", userId)
    .in("status", ["active", "trialing", "past_due", "unpaid"])
    .limit(1)
    .maybeSingle();
  return Boolean(data?.id);
}

export async function sendBillingReminders(
  client: SupabaseClient,
  now = new Date()
): Promise<{ trial: number; annual: number; paymentDue: number }> {
  const counts = { trial: 0, annual: 0, paymentDue: 0 };
  if (isBetaProductAccessOpen(now)) return counts;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = client as any;

  const { data: trials } = await db
    .from("billing_customers")
    .select("user_id,intro_ends_at")
    .not("intro_ends_at", "is", null)
    .gt("intro_ends_at", now.toISOString());

  for (const row of trials ?? []) {
    const days = trialReminderDays(daysRemaining(row.intro_ends_at as string, now));
    if (!days) continue;
    if (await hasLiveSubscription(client, row.user_id as string)) continue;
    const contact = await reminderRecipient(client, row.user_id as string);
    if (!contact) continue;
    try {
      await sendOnce(client, {
        key: `trial-ending/${row.user_id}/${days}`,
        userId: row.user_id as string,
        to: contact.email,
        template: EMAIL_TEMPLATE_TRIAL_ENDING,
        variables: {
          USER_NAME: contact.name,
          TRIAL_END: new Date(row.intro_ends_at as string).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          }),
          OFFER_LINE:
            "Monthly plans are 50% off for the first 3 months after the trial. Choose a plan from the billing page.",
        },
      });
      counts.trial += 1;
    } catch (err) {
      console.error("[billing] trial reminder failed", err);
    }
  }

  const { data: subs } = await db
    .from("billing_subscriptions")
    .select("id,user_id,status,plan_tier,billing_interval,current_period_end,cancel_at_period_end,past_due_since")
    .in("status", ["active", "past_due", "unpaid"]);

  for (const sub of subs ?? []) {
    const contact = await reminderRecipient(client, sub.user_id as string);
    if (!contact) continue;
    const planName = getPricingPlan(sub.plan_tier)?.name ?? "BeyondxG";

    if (
      sub.status === "active" &&
      sub.billing_interval === "annual" &&
      !sub.cancel_at_period_end &&
      sub.current_period_end
    ) {
      const days = annualReminderDays(daysRemaining(sub.current_period_end as string, now));
      if (days) {
        const plan = getPricingPlan(sub.plan_tier);
        try {
          await sendOnce(client, {
            key: `annual-renewal/${sub.id}/${days}`,
            userId: sub.user_id as string,
            to: contact.email,
            template: EMAIL_TEMPLATE_ANNUAL_RENEWAL,
            variables: {
              USER_NAME: contact.name,
              PLAN_NAME: planName,
              NEXT_CHARGE: new Date(sub.current_period_end as string).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
              }),
              AMOUNT: formatEurAmount(Math.round((plan?.priceAnnualEur ?? 0) * 100), "eur"),
            },
          });
          counts.annual += 1;
        } catch (err) {
          console.error("[billing] annual reminder failed", err);
        }
      }
    }

    if ((sub.status === "past_due" || sub.status === "unpaid") && sub.past_due_since) {
      const graceEnd = new Date(
        new Date(sub.past_due_since as string).getTime() + PAYMENT_GRACE_HOURS * 60 * 60 * 1000
      );
      const hoursLeft = (graceEnd.getTime() - now.getTime()) / (60 * 60 * 1000);
      if (hoursLeft > 0 && hoursLeft <= 24) {
        try {
          await sendOnce(client, {
            key: `payment-due/${sub.id}`,
            userId: sub.user_id as string,
            to: contact.email,
            template: EMAIL_TEMPLATE_PAYMENT_DUE,
            variables: {
              USER_NAME: contact.name,
              PLAN_NAME: planName,
              NEXT_CHARGE: formatUnixDate(Math.floor(graceEnd.getTime() / 1000)),
            },
          });
          counts.paymentDue += 1;
        } catch (err) {
          console.error("[billing] payment-due reminder failed", err);
        }
      }
    }
  }

  return counts;
}
