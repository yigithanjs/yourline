-- Each published revision has its own furthest completed scene.
create table public.course_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson text not null check (lesson ~ '^[a-z0-9-]{1,48}$'),
  revision bigint not null check (revision > 0),
  reached smallint not null,
  total smallint not null check (total between 1 and 100),
  check (reached between 1 and total),
  primary key (user_id, lesson, revision)
);
alter table public.course_progress enable row level security;
revoke all on public.course_progress from public, anon, authenticated;
grant select, insert, update on public.course_progress to authenticated;
grant select on public.course_progress to service_role;
create policy own_course_progress on public.course_progress
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- A late request from a different tab or offline device cannot undo completion.
create function public.guard_course_progress() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.total <> old.total or new.reached <= old.reached then
    return null;
  end if;
  return new;
end;
$$;
create trigger course_progress_forward_only before update on public.course_progress
  for each row execute function public.guard_course_progress();
