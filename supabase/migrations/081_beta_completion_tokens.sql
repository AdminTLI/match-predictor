-- Self-serve beta registration: email a completion link, then create the account.

alter table public.beta_applications
  add column if not exists completion_token_hash text,
  add column if not exists completion_token_expires_at timestamptz,
  add column if not exists completion_email_sent_at timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists beta_access_id uuid references public.beta_access (id) on delete set null;

alter table public.beta_applications
  drop constraint if exists beta_applications_status_check;

alter table public.beta_applications
  add constraint beta_applications_status_check
  check (status in ('pending', 'invited', 'declined', 'withdrawn', 'completed'));

create unique index if not exists beta_applications_completion_token_hash_uidx
  on public.beta_applications (completion_token_hash)
  where completion_token_hash is not null;

create index if not exists beta_applications_beta_access_id_idx
  on public.beta_applications (beta_access_id)
  where beta_access_id is not null;

comment on column public.beta_applications.completion_token_hash is
  'SHA-256 hash of the one-time account-completion token emailed to the applicant.';

comment on column public.beta_applications.status is
  'pending | invited | declined | withdrawn | completed. invited means a completion email was sent.';
