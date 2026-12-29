-- Trial day-0, discount reuse, cancel and refund records, webhook status, email log.
-- Service role only. Explicit deny policies keep anon and authenticated roles out.

alter table public.beta_access
  add column if not exists email_verified_at timestamptz;

comment on column public.beta_access.email_verified_at is
  'When the account finished setup from the emailed completion link. Day 0 of a new free trial.';

alter table public.billing_customers
  add column if not exists trial_welcome_seen_at timestamptz,
  add column if not exists launch_trial_granted_at timestamptz,
  add column if not exists post_trial_discount_used_at timestamptz,
  add column if not exists save_offer_used_at timestamptz;

comment on column public.billing_customers.trial_welcome_seen_at is
  'When the one-time trial-started notice was dismissed.';
comment on column public.billing_customers.launch_trial_granted_at is
  'When an existing account received its fresh 14-day trial after billing launch. Set once.';
comment on column public.billing_customers.post_trial_discount_used_at is
  'When this account first received the post-trial monthly discount.';
comment on column public.billing_customers.save_offer_used_at is
  'When this account accepted the one-time cancel-save discount.';

alter table public.billing_subscriptions
  add column if not exists past_due_since timestamptz,
  add column if not exists access_revoked_at timestamptz,
  add column if not exists stripe_created_at timestamptz,
  add column if not exists cancel_reason text,
  add column if not exists payment_fingerprint text;

create index if not exists billing_subscriptions_past_due_since_idx
  on public.billing_subscriptions (past_due_since)
  where past_due_since is not null;

alter table public.billing_webhook_events
  add column if not exists status text not null default 'done',
  add column if not exists claimed_at timestamptz not null default now();

alter table public.billing_webhook_events
  drop constraint if exists billing_webhook_events_status_check;

alter table public.billing_webhook_events
  add constraint billing_webhook_events_status_check
  check (status in ('processing', 'done'));

create table if not exists public.billing_discount_redemptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.beta_access(id) on delete set null,
  kind text not null check (kind in ('post_trial_50', 'save_monthly_25', 'save_annual_25')),
  stripe_payment_method_fingerprint text,
  normalized_email text not null,
  redeemed_at timestamptz not null default now()
);

create index if not exists billing_discount_redemptions_fingerprint_idx
  on public.billing_discount_redemptions (stripe_payment_method_fingerprint)
  where stripe_payment_method_fingerprint is not null;

create index if not exists billing_discount_redemptions_email_idx
  on public.billing_discount_redemptions (normalized_email);

create index if not exists billing_discount_redemptions_user_idx
  on public.billing_discount_redemptions (user_id, kind);

alter table public.billing_discount_redemptions enable row level security;

create table if not exists public.billing_cancellations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.beta_access(id) on delete cascade,
  subscription_id text,
  plan_tier text,
  billing_interval text,
  reason text not null,
  note text,
  save_offer_shown boolean not null default false,
  save_offer_accepted boolean not null default false,
  refund_cents integer,
  created_at timestamptz not null default now()
);

create index if not exists billing_cancellations_user_idx
  on public.billing_cancellations (user_id, created_at desc);

alter table public.billing_cancellations enable row level security;

create table if not exists public.billing_refund_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.beta_access(id) on delete cascade,
  reason text not null,
  note text,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);

create index if not exists billing_refund_requests_user_idx
  on public.billing_refund_requests (user_id, created_at desc);

alter table public.billing_refund_requests enable row level security;

create table if not exists public.billing_email_log (
  idempotency_key text primary key,
  user_id uuid references public.beta_access(id) on delete set null,
  template text not null,
  sent_at timestamptz not null default now()
);

alter table public.billing_email_log enable row level security;

create table if not exists public.profile_email_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.beta_access(id) on delete cascade,
  new_email text not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists profile_email_changes_user_idx
  on public.profile_email_changes (user_id, created_at desc);

alter table public.profile_email_changes enable row level security;

do $$
declare
  tbl text;
  pol_name text;
  deny_tables text[] := array[
    'billing_customers',
    'billing_subscriptions',
    'billing_webhook_events',
    'billing_intro_redemptions',
    'billing_intro_attempts',
    'billing_discount_redemptions',
    'billing_cancellations',
    'billing_refund_requests',
    'billing_email_log',
    'profile_email_changes'
  ];
begin
  foreach tbl in array deny_tables
  loop
    if to_regclass('public.' || tbl) is null then
      continue;
    end if;
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on table public.%I from anon, authenticated', tbl);
    pol_name := tbl || '_no_public_access';
    execute format('drop policy if exists %I on public.%I', pol_name, tbl);
    execute format(
      'create policy %I on public.%I for all to anon, authenticated using (false) with check (false)',
      pol_name,
      tbl
    );
  end loop;
end $$;

comment on table public.billing_discount_redemptions is
  'Post-trial and cancel-save discount use, keyed by account, card fingerprint, and normalised email. Service role only.';
comment on table public.billing_cancellations is
  'Cancellation reasons and whether the save offer was accepted. Service role only.';
comment on table public.billing_refund_requests is
  'Refund requests sent to support. Service role only.';
comment on table public.billing_email_log is
  'Sent billing emails, so retries do not send duplicates. Service role only.';
comment on table public.profile_email_changes is
  'Pending email changes. The new address replaces the old one only after the emailed link is confirmed. Service role only.';
