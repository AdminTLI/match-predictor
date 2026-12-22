# Stripe billing test checklist (test mode)

## Prerequisites

1. Apply migration `073_billing_entitlements.sql` to your Supabase project.
2. Fill Stripe env vars from `.env.example` / `docs/STRIPE_BILLING_SETUP.md`.
3. Terminal A: `npm run dev`
4. Terminal B: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`  
   Copy the printed `whsec_...` into `STRIPE_WEBHOOK_SECRET`.

## Flows

1. **Intro**
   - Sign in as a fresh accepted user.
   - Open `/billing` → Start €1 / 14-day intro → pay with test card `4242…`.
   - Confirm webhook `checkout.session.completed` → 200.
   - `/billing` shows Intro (full access); Value / Portfolio / Overall unlock.

2. **Anti-abuse (same card)**
   - Create a second accepted account.
   - Attempt intro with the same test card.
   - Expect: no intro granted (refund path / error); fingerprint blocked.

3. **Anti-abuse (disposable email / velocity)**
   - Signup or checkout with `*@mailinator.com` → rejected.
   - Rapid intro attempts from same IP → 429 after limit.

4. **Intro expiry → plan picker**
   - In Supabase, set `billing_customers.intro_ends_at` to the past for the user.
   - Reload app → hard gate → `/billing#plans`.
   - Confirm intro does **not** auto-charge a paid plan.

5. **Subscribe Pulse / Edge / Oracle**
   - From plan picker, checkout monthly and annual for each tier.
   - Confirm entitlements and nav plan chip update after webhook.

6. **Portal**
   - `/billing` → Open billing portal → update PM / view invoice / cancel.
   - Confirm cancel-at-period-end reflects on `/billing`.

7. **Tier gates**
   - Pulse: Value chapter locked on `/predict`; `/value` blurs metrics; Overall/Reliability locked; Follow shows Unlock; Portfolio upgrade wall.
   - Edge: Value unlocked; Overall/Reliability still locked; Follow works; Portfolio wall.
   - Oracle: all unlocked (AI remains coming soon).
