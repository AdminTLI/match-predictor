import type Stripe from "stripe";
import { getPlanPriceId } from "@/lib/billing/config";
import type { PaidPlanTier } from "@/lib/billing/types";

export function buildAnnualThenMonthlyPhases(opts: {
  annualPriceId: string;
  monthlyPriceId: string;
  startDate: number;
  endDate: number;
}): Stripe.SubscriptionScheduleUpdateParams.Phase[] {
  return [
    {
      items: [{ price: opts.annualPriceId, quantity: 1 }],
      start_date: opts.startDate,
      end_date: opts.endDate,
    },
    {
      items: [{ price: opts.monthlyPriceId, quantity: 1 }],
    },
  ];
}

export async function ensureAnnualThenMonthlySchedule(
  stripe: Stripe,
  sub: Stripe.Subscription,
  plan: PaidPlanTier
): Promise<void> {
  const annualPriceId = getPlanPriceId(plan, "annual");
  const monthlyPriceId = getPlanPriceId(plan, "monthly");
  if (!annualPriceId || !monthlyPriceId) return;

  const currentPrice = sub.items.data[0]?.price;
  const currentPriceId = typeof currentPrice === "string" ? currentPrice : currentPrice?.id;
  if (currentPriceId !== annualPriceId) return;
  if (sub.schedule) return;
  if (sub.cancel_at_period_end) return;

  const periodStart =
    (sub as { current_period_start?: number }).current_period_start ??
    sub.items.data[0]?.current_period_start;
  const periodEnd =
    (sub as { current_period_end?: number }).current_period_end ??
    sub.items.data[0]?.current_period_end;
  if (!periodStart || !periodEnd) return;

  const schedule = await stripe.subscriptionSchedules.create({
    from_subscription: sub.id,
  });

  await stripe.subscriptionSchedules.update(schedule.id, {
    end_behavior: "release",
    phases: buildAnnualThenMonthlyPhases({
      annualPriceId,
      monthlyPriceId,
      startDate: schedule.phases[0]?.start_date ?? periodStart,
      endDate: schedule.phases[0]?.end_date ?? periodEnd,
    }),
  });
}
