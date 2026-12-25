-- Allow signup clickwrap events now that beta accounts open immediately.

alter table public.legal_acceptances
  drop constraint if exists legal_acceptances_event_type_check;

alter table public.legal_acceptances
  add constraint legal_acceptances_event_type_check
  check (event_type in ('beta_apply', 'signup', 'first_login', 'reaccept', 'checkout'));
