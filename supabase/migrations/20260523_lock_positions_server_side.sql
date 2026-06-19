-- Lock production position rows behind server-controlled access.
--
-- Apply only after the deployed app has SUPABASE_SERVICE_ROLE_KEY configured as
-- a server-only environment variable. The service role bypasses RLS for the
-- Next.js server routes, while browser clients using the publishable key can no
-- longer query public.positions directly.

alter table public.positions enable row level security;

drop policy if exists positions_select_all on public.positions;
