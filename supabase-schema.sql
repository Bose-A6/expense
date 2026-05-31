create table if not exists public.splitter_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null,
  initials text not null,
  av_class text not null default 'av-a',
  updated_at timestamptz not null default now()
);

create table if not exists public.splitter_user_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.splitter_profiles enable row level security;
alter table public.splitter_user_data enable row level security;

grant usage on schema public to authenticated;
grant select, insert, update on public.splitter_profiles to authenticated;
grant select, insert, update on public.splitter_user_data to authenticated;

drop policy if exists "profiles_select_own" on public.splitter_profiles;
drop policy if exists "profiles_insert_own" on public.splitter_profiles;
drop policy if exists "profiles_update_own" on public.splitter_profiles;
drop policy if exists "data_select_own" on public.splitter_user_data;
drop policy if exists "data_insert_own" on public.splitter_user_data;
drop policy if exists "data_update_own" on public.splitter_user_data;

create policy "profiles_select_own"
on public.splitter_profiles for select
to authenticated
using (auth.uid() = id);

create policy "profiles_insert_own"
on public.splitter_profiles for insert
to authenticated
with check (auth.uid() = id);

create policy "profiles_update_own"
on public.splitter_profiles for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

create policy "data_select_own"
on public.splitter_user_data for select
to authenticated
using (auth.uid() = user_id);

create policy "data_insert_own"
on public.splitter_user_data for insert
to authenticated
with check (auth.uid() = user_id);

create policy "data_update_own"
on public.splitter_user_data for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
