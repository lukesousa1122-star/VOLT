
-- Add an explicit profile relation for nested PostgREST profile selection.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'user_roles_profile_fk'
  ) then
    alter table public.user_roles
      add constraint user_roles_profile_fk
      foreign key (user_id) references public.profiles(id) on delete cascade;
  end if;
end $$;

-- Discord identity mapping is written only by a trusted linking function.
create table if not exists public.discord_account_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  discord_user_id text not null unique,
  linked_at timestamptz not null default now()
);
alter table public.discord_account_links enable row level security;
create policy "Users read own Discord link"
  on public.discord_account_links for select to authenticated
  using (user_id = auth.uid());
-- No browser insert/update/delete policies: linking is server-mediated.

-- VOLT Phase 2: tighten the starter's broad staff policies.
-- Run after 0001_initial.sql. No client can write user_roles.
create or replace function public.has_volt_role(allowed public.volt_role[])
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = any(allowed)
  );
$$;

drop policy if exists "Staff manage builds" on public.builds;
drop policy if exists "Staff manage catalog" on public.catalog_items;

create policy "Authorized staff insert builds"
on public.builds for insert to authenticated
with check (public.has_volt_role(array['OWNER','ADMIN','DEVELOPER']::public.volt_role[]) and created_by = auth.uid());

create policy "Authorized staff update builds"
on public.builds for update to authenticated
using (public.has_volt_role(array['OWNER','ADMIN','DEVELOPER']::public.volt_role[]))
with check (public.has_volt_role(array['OWNER','ADMIN','DEVELOPER']::public.volt_role[]));

create policy "Owner admin delete builds"
on public.builds for delete to authenticated
using (public.has_volt_role(array['OWNER','ADMIN']::public.volt_role[]));

create policy "Authorized staff insert catalog"
on public.catalog_items for insert to authenticated
with check (public.has_volt_role(array['OWNER','ADMIN']::public.volt_role[]) and created_by = auth.uid());

create policy "Authorized staff update catalog"
on public.catalog_items for update to authenticated
using (public.has_volt_role(array['OWNER','ADMIN']::public.volt_role[]))
with check (public.has_volt_role(array['OWNER','ADMIN']::public.volt_role[]));

create policy "Owner admin delete catalog"
on public.catalog_items for delete to authenticated
using (public.has_volt_role(array['OWNER','ADMIN']::public.volt_role[]));

-- Protect audit records from browser writes. Trusted functions use service role.
drop policy if exists "Staff read audit logs" on public.audit_logs;
create policy "Staff read audit logs"
on public.audit_logs for select to authenticated
using (public.has_volt_role(array['OWNER','ADMIN','SENIOR_MODERATOR']::public.volt_role[]));

-- Avoid allowing users to change profile ownership or privileged identity metadata.
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own basic profile"
on public.profiles for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create index if not exists builds_published_created_idx on public.builds(published, created_at desc);
create index if not exists catalog_active_sort_idx on public.catalog_items(active, sort_order);
create index if not exists audit_logs_created_idx on public.audit_logs(created_at desc);
