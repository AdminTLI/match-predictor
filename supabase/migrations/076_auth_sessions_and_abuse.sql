-- Revocable sessions, durable rate limits, and high-value API access logs.
-- Service role only. No public RLS policies.

create table if not exists public.auth_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.beta_access (id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  user_agent text,
  ip_hash text
);

create index if not exists auth_sessions_username_active_idx
  on public.auth_sessions (lower(username), created_at)
  where revoked_at is null;

create index if not exists auth_sessions_expires_at_idx
  on public.auth_sessions (expires_at);

alter table public.auth_sessions enable row level security;

comment on table public.auth_sessions is
  'Revocable login sessions. Personal accounts are capped at 2 concurrent devices.';

create table if not exists public.api_rate_limits (
  bucket_key text primary key,
  hit_count integer not null default 0,
  reset_at timestamptz not null
);

alter table public.api_rate_limits enable row level security;

comment on table public.api_rate_limits is
  'Durable fixed-window counters for product and public API quotas.';

create table if not exists public.api_access_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  username text,
  route text not null,
  status integer not null,
  ip_hash text,
  flag text
);

create index if not exists api_access_events_created_at_idx
  on public.api_access_events (created_at desc);

create index if not exists api_access_events_username_created_idx
  on public.api_access_events (username, created_at desc);

alter table public.api_access_events enable row level security;

comment on table public.api_access_events is
  'High-value API usage for abuse review. No full response payloads.';
