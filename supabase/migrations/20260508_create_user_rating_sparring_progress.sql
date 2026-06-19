-- Rating Sparring cloud progress
-- NOTE: Run in Supabase SQL Editor (manual execution required).

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.user_rating_sparring_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  bucket integer not null check (bucket between 700 and 2500 and bucket % 100 = 0),
  outplayed integer not null default 0 check (outplayed >= 0),
  attempts integer not null default 0 check (attempts >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, bucket),
  constraint user_rating_sparring_progress_outplayed_lte_attempts
    check (outplayed <= attempts)
);

create index if not exists idx_user_rating_sparring_progress_user_updated
  on public.user_rating_sparring_progress (user_id, updated_at desc);

drop trigger if exists trg_user_rating_sparring_progress_set_updated_at
  on public.user_rating_sparring_progress;
create trigger trg_user_rating_sparring_progress_set_updated_at
before update on public.user_rating_sparring_progress
for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.user_rating_sparring_progress
  to authenticated;

alter table public.user_rating_sparring_progress enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'user_rating_sparring_progress'
      and policyname = 'user_rating_sparring_progress_select_own'
  ) then
    create policy user_rating_sparring_progress_select_own
      on public.user_rating_sparring_progress
      for select using (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'user_rating_sparring_progress'
      and policyname = 'user_rating_sparring_progress_insert_own'
  ) then
    create policy user_rating_sparring_progress_insert_own
      on public.user_rating_sparring_progress
      for insert with check (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'user_rating_sparring_progress'
      and policyname = 'user_rating_sparring_progress_update_own'
  ) then
    create policy user_rating_sparring_progress_update_own
      on public.user_rating_sparring_progress
      for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'user_rating_sparring_progress'
      and policyname = 'user_rating_sparring_progress_delete_own'
  ) then
    create policy user_rating_sparring_progress_delete_own
      on public.user_rating_sparring_progress
      for delete using (auth.uid() = user_id);
  end if;
end
$$;

create or replace function public.increment_rating_sparring_progress(
  p_bucket integer,
  p_outplayed_delta integer,
  p_attempt_delta integer
)
returns table (
  bucket integer,
  outplayed integer,
  attempts integer,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_outplayed_delta integer := greatest(0, coalesce(p_outplayed_delta, 0));
  v_attempt_delta integer := greatest(0, coalesce(p_attempt_delta, 0));
begin
  if v_user_id is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  if p_bucket < 700 or p_bucket > 2500 or p_bucket % 100 <> 0 then
    raise exception 'invalid rating sparring bucket' using errcode = '22023';
  end if;

  v_outplayed_delta := least(v_outplayed_delta, v_attempt_delta);

  return query
  insert into public.user_rating_sparring_progress (
    user_id,
    bucket,
    outplayed,
    attempts
  )
  values (
    v_user_id,
    p_bucket,
    v_outplayed_delta,
    v_attempt_delta
  )
  on conflict (user_id, bucket) do update
  set
    outplayed = public.user_rating_sparring_progress.outplayed + excluded.outplayed,
    attempts = public.user_rating_sparring_progress.attempts + excluded.attempts,
    updated_at = now()
  returning
    user_rating_sparring_progress.bucket,
    user_rating_sparring_progress.outplayed,
    user_rating_sparring_progress.attempts,
    user_rating_sparring_progress.updated_at;
end;
$$;

revoke all on function public.increment_rating_sparring_progress(integer, integer, integer) from public;
grant execute on function public.increment_rating_sparring_progress(integer, integer, integer)
  to authenticated;

drop function if exists public.merge_rating_sparring_progress(jsonb);
