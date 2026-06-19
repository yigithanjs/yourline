-- Prune legacy/non-key analytics events to reduce telemetry noise and storage.
-- NOTE: Run in Supabase SQL Editor (manual execution required).

delete from public.analytics_events
where event_name not in ('lesson_completed', 'paywall_exposed', 'upgrade_clicked');

-- Optional verification:
-- select
--   event_name,
--   count(*) as rows
-- from public.analytics_events
-- group by event_name
-- order by rows desc;
