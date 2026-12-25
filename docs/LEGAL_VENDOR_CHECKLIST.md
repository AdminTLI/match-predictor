# Vendor DPA and transfer checklist (internal)

The application cannot sign vendor contracts. Complete these items in each vendor dashboard or by email.

## Required processors

- [ ] Vercel: Data Processing Agreement, hosting region, and transfer tool (DPF and/or SCCs).
- [ ] Supabase: DPA, project region, and transfer tool.
- [ ] GitHub: DPA / customer terms covering CI/CD metadata.
- [ ] Stripe: DPA and transfer tool for payment data.
- [ ] Resend: DPA and transfer tool before production welcome, receipt, or marketing mail.
- [ ] Google Search Console: confirm the Google terms that apply to the property.

## If added later

- [ ] Any additional email / CRM vendor: DPA before any invite or marketing mail is sent from that vendor.
- [ ] Any analytics vendor: do not add scripts unless the Cookie notice and Privacy policy are updated first. Non-essential cookies need prior consent and an equally prominent reject option in the Netherlands.

## Product follow-up

- [ ] Apply `supabase/migrations/075_legal_acceptances.sql` on the production database.
- [ ] Apply `supabase/migrations/081_beta_completion_tokens.sql` on the production database.
- [ ] Publish the Resend template `complete-registration` before sending beta completion mail.
- [ ] Confirm Stripe webhook endpoint `/api/webhooks/stripe` is reachable without a user session.
- [ ] Confirm annual subscriptions receive a schedule that switches to the monthly price after the first year.
- [ ] Keep BeyondxG KvK / handelsnaam records aligned with the identity published on the legal pages.
