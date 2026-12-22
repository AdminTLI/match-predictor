-- Closed-beta interest applications. This is not account creation.
-- Service role inserts from the API; anon/authenticated are denied.

create table if not exists public.beta_applications (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  preferred_name text,
  primary_platform text,
  country text,
  role text,
  xg_experience text,
  weekly_research_time text,
  current_tools text[] not null default '{}',
  markets_of_interest text[] not null default '{}',
  leagues_of_interest text[] not null default '{}',
  willingness_to_pay text,
  preferred_billing text,
  feedback_willingness text,
  heard_from text,
  age_confirmed boolean not null default false,
  research_ack boolean not null default false,
  privacy_ack boolean not null default false,
  marketing_opt_in boolean not null default false,
  privacy_notice_version text not null,
  source text not null default 'beta',
  status text not null default 'pending'
    check (status in ('pending', 'invited', 'declined', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists beta_applications_email_uidx
  on public.beta_applications (lower(email));

create index if not exists beta_applications_created_at_idx
  on public.beta_applications (created_at desc);

create index if not exists beta_applications_status_idx
  on public.beta_applications (status);

alter table public.beta_applications enable row level security;

drop policy if exists "beta_applications_no_public_access" on public.beta_applications;

create policy "beta_applications_no_public_access"
  on public.beta_applications
  for all
  to anon, authenticated
  using (false)
  with check (false);

comment on table public.beta_applications is
  'Closed beta requests. Optional fields support cohort, UI, and pricing research. Not a user account.';

comment on column public.beta_applications.age_confirmed is
  'Eligibility gate only (18+). Not a date of birth and not special-category profiling.';

comment on column public.beta_applications.marketing_opt_in is
  'Separate optional consent for product updates beyond beta invite and onboarding email.';
