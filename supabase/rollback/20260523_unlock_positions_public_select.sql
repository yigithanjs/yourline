-- Rollback for supabase/migrations/20260523_lock_positions_server_side.sql.
--
-- Use only if the server-side position-data deployment fails after locking
-- public.positions behind app server routes.

alter table public.positions enable row level security;

drop policy if exists positions_select_all on public.positions;

create policy positions_select_all
  on public.positions
  for select
  using (true);
