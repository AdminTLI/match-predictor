-- System ledger of Value Board picks that qualify as the platform benchmark.
-- Service-role only (deny-all RLS). No user columns / no user content.

create table if not exists public.platform_benchmark_picks (
  id uuid primary key default gen_random_uuid(),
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
  stake numeric not null default 1 check (stake > 0),
  model_prob numeric,
  fair_odds numeric,
  ovr_score numeric not null,
  reliability_score numeric not null,
  qualified_at timestamptz not null default now(),
  status text not null default 'open'
    check (status in ('open', 'settled', 'void')),
  home_score int,
  away_score int,
  hit boolean,
  pnl numeric,
  settled_at timestamptz,
  source text not null default 'glpm',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint platform_benchmark_picks_match_row_uidx unique (match_sm_id, row_id)
);

create index if not exists platform_benchmark_picks_status_idx
  on public.platform_benchmark_picks (status);

create index if not exists platform_benchmark_picks_settled_at_idx
  on public.platform_benchmark_picks (settled_at desc nulls last);

create index if not exists platform_benchmark_picks_match_status_idx
  on public.platform_benchmark_picks (match_sm_id, status);

alter table public.platform_benchmark_picks enable row level security;

drop policy if exists "platform_benchmark_picks_no_public_access"
  on public.platform_benchmark_picks;
create policy "platform_benchmark_picks_no_public_access"
  on public.platform_benchmark_picks
  for all
  to anon, authenticated
  using (false)
  with check (false);

comment on table public.platform_benchmark_picks is
  'Append-only system ledger of qualifying Value Board picks (OVR/Reliability thresholds). Service role only. No user data.';
