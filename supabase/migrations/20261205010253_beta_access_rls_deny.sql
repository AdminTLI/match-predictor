-- Fix advisor: rls_enabled_no_policy on public.beta_access
-- Service role bypasses RLS; anon/authenticated get an explicit deny.
alter table public.beta_access enable row level security;

drop policy if exists "beta_access_no_public_access" on public.beta_access;

create policy "beta_access_no_public_access"
  on public.beta_access
  for all
  to anon, authenticated
  using (false)
  with check (false);
