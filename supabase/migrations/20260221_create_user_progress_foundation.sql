-- User progression + retention foundation for paid-beta readiness
-- NOTE: Run in Supabase SQL Editor (manual execution required).

-- Shared trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1) One-row-per-user progression snapshot
create table if not exists public.user_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  current_unit_id text,
  current_lesson_id text,
  streak_days integer not null default 0 check (streak_days >= 0),
  streak_anchor_date date,
  total_sessions integer not null default 0 check (total_sessions >= 0),
  sessions_this_week integer not null default 0 check (sessions_this_week >= 0),
  sessions_week_key date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_user_progress_set_updated_at on public.user_progress;
create trigger trg_user_progress_set_updated_at
before update on public.user_progress
for each row execute function public.set_updated_at();

-- 2) Lesson stars (best result per lesson)
create table if not exists public.user_lesson_stars (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null,
  best_stars smallint not null default 0 check (best_stars between 0 and 3),
  best_accuracy numeric(5,2) check (best_accuracy between 0 and 100),
  attempts integer not null default 0 check (attempts >= 0),
  last_accuracy numeric(5,2) check (last_accuracy between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create index if not exists idx_user_lesson_stars_user
  on public.user_lesson_stars (user_id);

drop trigger if exists trg_user_lesson_stars_set_updated_at on public.user_lesson_stars;
create trigger trg_user_lesson_stars_set_updated_at
before update on public.user_lesson_stars
for each row execute function public.set_updated_at();

-- 3) Weak queue (store position references, never full position payload)
create table if not exists public.user_weak_queue (
  user_id uuid not null references auth.users(id) on delete cascade,
  position_id uuid not null references public.positions(id) on delete cascade,
  next_review_at timestamptz not null,
  interval_days numeric(6,3) not null default 0.5 check (interval_days >= 0),
  ease_factor numeric(4,2) not null default 1.7 check (ease_factor >= 1.0 and ease_factor <= 3.0),
  attempts integer not null default 0 check (attempts >= 0),
  last_accuracy numeric(5,2) not null default 0 check (last_accuracy between 0 and 100),
  fingerprint_slug text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, position_id)
);

create index if not exists idx_user_weak_queue_due
  on public.user_weak_queue (user_id, next_review_at);

create index if not exists idx_user_weak_queue_updated
  on public.user_weak_queue (user_id, updated_at desc);

drop trigger if exists trg_user_weak_queue_set_updated_at on public.user_weak_queue;
create trigger trg_user_weak_queue_set_updated_at
before update on public.user_weak_queue
for each row execute function public.set_updated_at();

-- 4) Daily quest state by local day key
create table if not exists public.user_daily_quest_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day_key date not null,
  completed_quest_ids text[] not null default '{}',
  all_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, day_key),
  constraint user_daily_quest_days_completed_count
    check (cardinality(completed_quest_ids) <= 3)
);

create index if not exists idx_user_daily_quest_days_recent
  on public.user_daily_quest_days (user_id, day_key desc);

drop trigger if exists trg_user_daily_quest_days_set_updated_at on public.user_daily_quest_days;
create trigger trg_user_daily_quest_days_set_updated_at
before update on public.user_daily_quest_days
for each row execute function public.set_updated_at();

-- Permissions for authenticated users (enforced by RLS policies below)
grant select, insert, update, delete on public.user_progress to authenticated;
grant select, insert, update, delete on public.user_lesson_stars to authenticated;
grant select, insert, update, delete on public.user_weak_queue to authenticated;
grant select, insert, update, delete on public.user_daily_quest_days to authenticated;

-- RLS
alter table public.user_progress enable row level security;
alter table public.user_lesson_stars enable row level security;
alter table public.user_weak_queue enable row level security;
alter table public.user_daily_quest_days enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_progress' and policyname = 'user_progress_select_own'
  ) then
    create policy user_progress_select_own on public.user_progress
      for select using (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_progress' and policyname = 'user_progress_insert_own'
  ) then
    create policy user_progress_insert_own on public.user_progress
      for insert with check (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_progress' and policyname = 'user_progress_update_own'
  ) then
    create policy user_progress_update_own on public.user_progress
      for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_progress' and policyname = 'user_progress_delete_own'
  ) then
    create policy user_progress_delete_own on public.user_progress
      for delete using (auth.uid() = user_id);
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_lesson_stars' and policyname = 'user_lesson_stars_select_own'
  ) then
    create policy user_lesson_stars_select_own on public.user_lesson_stars
      for select using (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_lesson_stars' and policyname = 'user_lesson_stars_insert_own'
  ) then
    create policy user_lesson_stars_insert_own on public.user_lesson_stars
      for insert with check (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_lesson_stars' and policyname = 'user_lesson_stars_update_own'
  ) then
    create policy user_lesson_stars_update_own on public.user_lesson_stars
      for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_lesson_stars' and policyname = 'user_lesson_stars_delete_own'
  ) then
    create policy user_lesson_stars_delete_own on public.user_lesson_stars
      for delete using (auth.uid() = user_id);
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_weak_queue' and policyname = 'user_weak_queue_select_own'
  ) then
    create policy user_weak_queue_select_own on public.user_weak_queue
      for select using (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_weak_queue' and policyname = 'user_weak_queue_insert_own'
  ) then
    create policy user_weak_queue_insert_own on public.user_weak_queue
      for insert with check (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_weak_queue' and policyname = 'user_weak_queue_update_own'
  ) then
    create policy user_weak_queue_update_own on public.user_weak_queue
      for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_weak_queue' and policyname = 'user_weak_queue_delete_own'
  ) then
    create policy user_weak_queue_delete_own on public.user_weak_queue
      for delete using (auth.uid() = user_id);
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_daily_quest_days' and policyname = 'user_daily_quest_days_select_own'
  ) then
    create policy user_daily_quest_days_select_own on public.user_daily_quest_days
      for select using (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_daily_quest_days' and policyname = 'user_daily_quest_days_insert_own'
  ) then
    create policy user_daily_quest_days_insert_own on public.user_daily_quest_days
      for insert with check (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_daily_quest_days' and policyname = 'user_daily_quest_days_update_own'
  ) then
    create policy user_daily_quest_days_update_own on public.user_daily_quest_days
      for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'user_daily_quest_days' and policyname = 'user_daily_quest_days_delete_own'
  ) then
    create policy user_daily_quest_days_delete_own on public.user_daily_quest_days
      for delete using (auth.uid() = user_id);
  end if;
end
$$;
