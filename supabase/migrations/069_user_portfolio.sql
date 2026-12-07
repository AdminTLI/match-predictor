-- Personal portfolio: bookmakers, match follows, synced bet slip, positions.
-- Service-role only (deny-all RLS). App scopes every query by session-derived user_id.

create table if not exists public.user_bookmakers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.beta_access(id) on delete cascade,
  key text not null,
  label text not null,
  is_custom boolean not null default false,
  is_enabled boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_bookmakers_user_key_uidx unique (user_id, key)
);

create index if not exists user_bookmakers_user_id_idx
  on public.user_bookmakers (user_id);

create table if not exists public.user_match_follows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.beta_access(id) on delete cascade,
  match_sm_id int not null,
  league_sm_id int,
  home_team_name text,
  away_team_name text,
  kickoff_at timestamptz,
  source text not null default 'glpm',
  created_at timestamptz not null default now(),
  constraint user_match_follows_user_match_uidx unique (user_id, match_sm_id)
);

create index if not exists user_match_follows_user_id_idx
  on public.user_match_follows (user_id);

create index if not exists user_match_follows_match_sm_id_idx
  on public.user_match_follows (match_sm_id);

create table if not exists public.user_bet_slip_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.beta_access(id) on delete cascade,
  match_sm_id int not null,
  league_sm_id int,
  home_team_name text,
  away_team_name text,
  kickoff_at timestamptz,
  row_id text not null,
  market_label text not null,
  family text,
  market_key text,
  bookmaker_key text not null default 'toto',
  book_odds numeric not null check (book_odds > 1),
  stake numeric not null check (stake > 0),
  model_prob numeric,
  fair_odds numeric,
  source text not null default 'glpm',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_bet_slip_items_user_match_row_uidx unique (user_id, match_sm_id, row_id)
);

create index if not exists user_bet_slip_items_user_id_idx
  on public.user_bet_slip_items (user_id);

create table if not exists public.user_portfolio_positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.beta_access(id) on delete set null,
  match_sm_id int not null,
  league_sm_id int,
  home_team_name text,
  away_team_name text,
  kickoff_at timestamptz,
  row_id text not null,
  market_label text not null,
  family text,
  market_key text,
  bookmaker_key text not null default 'toto',
  book_odds numeric not null check (book_odds > 1),
  stake numeric not null check (stake > 0),
  model_prob numeric,
  fair_odds numeric,
  status text not null default 'open'
    check (status in ('open', 'settled', 'void', 'archived')),
  home_score int,
  away_score int,
  hit boolean,
  pnl numeric,
  settled_at timestamptz,
  archived_at timestamptz,
  anonymized_at timestamptz,
  source text not null default 'glpm',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_portfolio_positions_user_status_idx
  on public.user_portfolio_positions (user_id, status)
  where user_id is not null;

create index if not exists user_portfolio_positions_user_kickoff_idx
  on public.user_portfolio_positions (user_id, kickoff_at desc nulls last)
  where user_id is not null;

create index if not exists user_portfolio_positions_match_status_idx
  on public.user_portfolio_positions (match_sm_id, status);

create index if not exists user_portfolio_positions_archived_at_idx
  on public.user_portfolio_positions (archived_at)
  where status = 'archived' and anonymized_at is null;

alter table public.user_bookmakers enable row level security;
alter table public.user_match_follows enable row level security;
alter table public.user_bet_slip_items enable row level security;
alter table public.user_portfolio_positions enable row level security;

drop policy if exists "user_bookmakers_no_public_access" on public.user_bookmakers;
create policy "user_bookmakers_no_public_access"
  on public.user_bookmakers
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "user_match_follows_no_public_access" on public.user_match_follows;
create policy "user_match_follows_no_public_access"
  on public.user_match_follows
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "user_bet_slip_items_no_public_access" on public.user_bet_slip_items;
create policy "user_bet_slip_items_no_public_access"
  on public.user_bet_slip_items
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "user_portfolio_positions_no_public_access" on public.user_portfolio_positions;
create policy "user_portfolio_positions_no_public_access"
  on public.user_portfolio_positions
  for all
  to anon, authenticated
  using (false)
  with check (false);

comment on table public.user_bookmakers is
  'Per-user bookmaker presets/customs for portfolio tagging. Service role only.';
comment on table public.user_match_follows is
  'Per-user followed GLPM fixtures. Service role only.';
comment on table public.user_bet_slip_items is
  'Server-synced draft bet slip (singles). Service role only.';
comment on table public.user_portfolio_positions is
  'Committed portfolio singles with settlement/archive/anonymize lifecycle. Service role only.';
