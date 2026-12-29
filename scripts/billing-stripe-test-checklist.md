# Stripe billing test checklist (test mode)

## Prerequisites

1. Apply migration `073_billing_entitlements.sql` to your Supabase project.
2. Fill Stripe env vars from `.env.example` / `docs/STRIPE_BILLING_SETUP.md`.
3. Terminal A: `npm run dev`
4. Terminal B: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`  
   Copy the printed `whsec_...` into `STRIPE_WEBHOOK_SECRET`.

## Flows

1. **Free trial**
   - Finish profile verification as a fresh accepted user.
   - Confirm `/billing` shows a 14-day free trial with full access.
   - Confirm `/billing` still shows Pulse, Edge, and Oracle so a plan can start during the trial.
   - Value / Portfolio / Overall unlock during the trial.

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
   - Pulse: Home, Teams, Predict (Value opportunities locked), xG, Tournaments. Value board, Portfolio, and History show an upgrade wall.
   - Edge: everything in Pulse, plus Value opportunities on `/predict`. Value board, Portfolio, and History stay locked.
   - Oracle: all unlocked (AI remains coming soon).
   - After trial with no plan: Home stays available; other app pages redirect to Home until a plan is chosen.
