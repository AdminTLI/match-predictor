-- Stripe billing: customers, subscriptions, webhook idempotency, intro anti-abuse.
-- Service-role only (deny-all RLS). App scopes every query by session-derived user_id.

create table if not exists public.billing_customers (
  user_id uuid primary key references public.beta_access(id) on delete cascade,
  stripe_customer_id text not null unique,
  email text,
  intro_offer_used boolean not null default false,
  intro_started_at timestamptz,
  intro_ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists billing_customers_stripe_customer_id_idx
  on public.billing_customers (stripe_customer_id);

create index if not exists billing_customers_intro_ends_at_idx
  on public.billing_customers (intro_ends_at);

alter table public.billing_customers enable row level security;

create table if not exists public.billing_subscriptions (
  id text primary key,
  user_id uuid not null references public.beta_access(id) on delete cascade,
  status text not null,
  plan_tier text check (plan_tier is null or plan_tier in ('pulse', 'edge', 'oracle')),
  price_id text,
  billing_interval text check (
    billing_interval is null or billing_interval in ('monthly', 'annual')
  ),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists billing_subscriptions_user_id_idx
  on public.billing_subscriptions (user_id);

create index if not exists billing_subscriptions_status_idx
  on public.billing_subscriptions (status);

alter table public.billing_subscriptions enable row level security;

create table if not exists public.billing_webhook_events (
  event_id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);

alter table public.billing_webhook_events enable row level security;

-- Durable intro redemptions (retain after account delete for anti-reuse window).
create table if not exists public.billing_intro_redemptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.beta_access(id) on delete set null,
  stripe_customer_id text,
  stripe_payment_method_fingerprint text not null,
  normalized_email text not null,
  ip_hash text,
  redeemed_at timestamptz not null default now(),
  constraint billing_intro_redemptions_fingerprint_uidx
    unique (stripe_payment_method_fingerprint)
);

create index if not exists billing_intro_redemptions_email_idx
  on public.billing_intro_redemptions (normalized_email);

create index if not exists billing_intro_redemptions_redeemed_at_idx
  on public.billing_intro_redemptions (redeemed_at desc);

alter table public.billing_intro_redemptions enable row level security;

-- Short-retention velocity signals for intro checkout attempts.
create table if not exists public.billing_intro_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.beta_access(id) on delete set null,
  normalized_email text not null,
  email_domain text not null,
  ip_hash text,
  created_at timestamptz not null default now()
);

create index if not exists billing_intro_attempts_ip_created_idx
  on public.billing_intro_attempts (ip_hash, created_at desc);

create index if not exists billing_intro_attempts_domain_created_idx
  on public.billing_intro_attempts (email_domain, created_at desc);

alter table public.billing_intro_attempts enable row level security;

comment on table public.billing_customers is
  'Stripe customer link + €1/14-day intro window. Service role only.';

comment on table public.billing_subscriptions is
  'Stripe subscription mirror synced from webhooks. Service role only.';

comment on table public.billing_webhook_events is
  'Processed Stripe event.id values for idempotency. Service role only.';

comment on table public.billing_intro_redemptions is
  'One intro per payment-method fingerprint (and email). Retained for abuse prevention (Art. 6(1)(f)).';

comment on table public.billing_intro_attempts is
  'Intro checkout velocity signals (hashed IP + email domain). Service role only.';
