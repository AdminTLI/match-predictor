import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { getStripeWebhookSecret } from "@/lib/billing/config";
import { getStripe, tryGetStripe } from "@/lib/billing/stripe";
import {
  claimWebhookEvent,
  fulfillIntroCheckout,
  fulfillSubscriptionCheckout,
  markSubscriptionDeleted,
  upsertSubscriptionFromStripe,
} from "@/lib/billing/sync";
import { sendInvoicePaymentFailed, sendInvoiceReceipt } from "@/lib/email/messages";
import { tryCreateServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!tryGetStripe()) {
    return NextResponse.json({ error: "Stripe not configured" }, { status: 503 });
  }

  const webhookSecret = getStripeWebhookSecret();
  if (!webhookSecret) {
    return NextResponse.json(
      { error: "STRIPE_WEBHOOK_SECRET not configured" },
      { status: 503 }
    );
  }

  const client = tryCreateServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing stripe-signature" }, { status: 400 });
  }

  const rawBody = await request.text();
  const stripe = getStripe();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error("[stripe webhook] signature verification failed", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    const claim = await claimWebhookEvent(client, event.id, event.type);
    if (claim === "duplicate") {
      return NextResponse.json({ received: true, duplicate: true });
    }

    try {
      await dispatchStripeEvent(client, event);
    } catch (err) {
      // Allow Stripe retries by releasing the claim if processing failed.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (client as any)
        .from("billing_webhook_events")
        .delete()
        .eq("event_id", event.id);
      throw err;
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("[stripe webhook] handler error", err);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }
}

async function dispatchStripeEvent(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: any,
  event: Stripe.Event
): Promise<void> {
  const stripe = getStripe();

  switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.payment_status === "unpaid") break;
        if (session.metadata?.checkoutMode === "intro" || session.mode === "payment") {
          if (session.metadata?.checkoutMode === "intro") {
            await fulfillIntroCheckout(client, session);
          }
        }
        if (
          session.metadata?.checkoutMode === "subscription" ||
          session.mode === "subscription"
        ) {
          await fulfillSubscriptionCheckout(client, session);
        }
        break;
      }
      case "checkout.session.async_payment_failed": {
        console.warn(
          "[stripe webhook] async payment failed",
          (event.data.object as Stripe.Checkout.Session).id
        );
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated": {
        await upsertSubscriptionFromStripe(
          client,
          event.data.object as Stripe.Subscription
        );
        break;
      }
      case "customer.subscription.deleted": {
        await markSubscriptionDeleted(
          client,
          (event.data.object as Stripe.Subscription).id
        );
        break;
      }
      case "invoice.paid":
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const subRef = (
          invoice as Stripe.Invoice & {
            subscription?: string | Stripe.Subscription | null;
          }
        ).subscription;
        const subId =
          typeof subRef === "string" ? subRef : subRef?.id ?? null;
        if (subId) {
          const sub = await stripe.subscriptions.retrieve(subId);
          await upsertSubscriptionFromStripe(client, sub);
        }
        if (event.type === "invoice.paid") {
          await sendInvoiceReceipt({ client, invoice });
        }
        if (event.type === "invoice.payment_failed") {
          await sendInvoicePaymentFailed({ client, invoice });
        }
        break;
      }
      case "charge.dispute.created":
      case "charge.refunded":
      case "radar.early_fraud_warning.created": {
        console.warn("[stripe webhook] risk event", event.type, event.id);
        break;
      }
    default:
      break;
  }
}
