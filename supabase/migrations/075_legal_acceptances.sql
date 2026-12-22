-- Versioned legal acceptance log. Service role writes only.

alter table public.beta_applications
  add column if not exists terms_ack boolean not null default false,
  add column if not exists terms_version text;

comment on column public.beta_applications.terms_ack is
  'Unchecked clickwrap: applicant agreed to the current Terms of Use.';

create table if not exists public.legal_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.beta_access (id) on delete set null,
  username text,
  email text,
  event_type text not null
    check (event_type in ('beta_apply', 'first_login', 'reaccept', 'checkout')),
  terms_version text not null,
  privacy_version text not null,
  disclaimer_version text not null,
  cookies_version text,
  withdrawal_waiver boolean not null default false,
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists legal_acceptances_user_id_idx
  on public.legal_acceptances (user_id, created_at desc);

create index if not exists legal_acceptances_username_idx
  on public.legal_acceptances (lower(username), created_at desc);

create index if not exists legal_acceptances_email_idx
  on public.legal_acceptances (lower(email), created_at desc);

alter table public.legal_acceptances enable row level security;

drop policy if exists "legal_acceptances_no_public_access" on public.legal_acceptances;

create policy "legal_acceptances_no_public_access"
  on public.legal_acceptances
  for all
  to anon, authenticated
  using (false)
  with check (false);

comment on table public.legal_acceptances is
  'Server-side log of Terms acceptance: timestamp, IP, user, and document versions.';
