-- Lichess account linking.
-- Stores identity only; OAuth access tokens are intentionally not persisted.

create table if not exists public.user_lichess_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  lichess_id text not null unique,
  username text not null,
  profile_url text not null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_lichess_accounts_username
  on public.user_lichess_accounts (lower(username));

drop trigger if exists trg_user_lichess_accounts_set_updated_at
  on public.user_lichess_accounts;
create trigger trg_user_lichess_accounts_set_updated_at
before update on public.user_lichess_accounts
for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.user_lichess_accounts to authenticated;

alter table public.user_lichess_accounts enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'user_lichess_accounts'
      and policyname = 'user_lichess_accounts_select_own'
  ) then
    create policy user_lichess_accounts_select_own
      on public.user_lichess_accounts
      for select using (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'user_lichess_accounts'
      and policyname = 'user_lichess_accounts_insert_own'
  ) then
    create policy user_lichess_accounts_insert_own
      on public.user_lichess_accounts
      for insert with check (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'user_lichess_accounts'
      and policyname = 'user_lichess_accounts_update_own'
  ) then
    create policy user_lichess_accounts_update_own
      on public.user_lichess_accounts
      for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'user_lichess_accounts'
      and policyname = 'user_lichess_accounts_delete_own'
  ) then
    create policy user_lichess_accounts_delete_own
      on public.user_lichess_accounts
      for delete using (auth.uid() = user_id);
  end if;
end
$$;
