# Stripe billing setup checklist

## Products & prices (EUR)

Create **separate Products** per tier (Pulse, Edge, Oracle). The 14-day trial is free and starts in-app after profile verification, so there is no Intro product.

| Product | Price | Type |
| --- | --- | --- |
| Pulse | €14.99 / month | Recurring monthly |
| Pulse | €149.90 / year | Recurring yearly (10× monthly) |
| Edge | €39.99 / month | Recurring monthly |
| Edge | €399.90 / year | Recurring yearly |
| Oracle | €99.99 / month | Recurring monthly |
| Oracle | €999.90 / year | Recurring yearly |

Create a coupon `STRIPE_COUPON_POST_TRIAL_50`: 50% off, duration repeating, 3 months. Checkout applies it to monthly plans after the free trial.

Copy each Price ID into Vercel / `.env.local` (`STRIPE_PRICE_*`).

## Customer Portal

Dashboard → Settings → Billing → Customer portal:

- Payment method update
- Invoice history
- Cancel subscription
- (Optional) plan upgrades/downgrades between Pulse / Edge / Oracle

## Tax

1. Activate Stripe Tax Settings and register for NL/EU as needed.
2. Set product tax codes and price `tax_behavior`.
3. Only then set `STRIPE_TAX_ENABLED=true` so Checkout uses `automatic_tax`.

## Radar / abuse

- Enable Radar; turn on Free trial abuse / saved payment method risk where available.
- Account farming (Radar Pro): block `account_farming_risk_level = highest` if preview is available.
- App enforces one intro per payment-method fingerprint + normalized email.

## Webhooks

Endpoint: `POST /api/webhooks/stripe`

Events:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `invoice.paid`
- `invoice.payment_failed`
- `charge.dispute.created`
- `charge.refunded`
- `radar.early_fraud_warning.created`

Local: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`
