-- Free trial can start after profile completion, before a Stripe customer exists.
alter table public.billing_customers
  alter column stripe_customer_id drop not null;

comment on table public.billing_customers is
  'Stripe customer link + 14-day free trial window. Service role only.';
