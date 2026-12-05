-- App auth roles for beta_access accounts (admin reserved for later privileged flows).
alter table public.beta_access
  add column if not exists role text not null default 'user';

alter table public.beta_access
  drop constraint if exists beta_access_role_check;

alter table public.beta_access
  add constraint beta_access_role_check
  check (role in ('user', 'admin'));

create index if not exists beta_access_role_idx
  on public.beta_access (role);

comment on column public.beta_access.role is
  'user | admin. Admins are provisioned accounts; role is carried in session for future gated features.';

-- Backfill from source marker used before this column existed.
update public.beta_access
set role = 'admin'
where lower(coalesce(source, '')) = 'admin'
  and role is distinct from 'admin';
