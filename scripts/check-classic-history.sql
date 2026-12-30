-- Run in a restricted SQL session before and after the beta migrations while
-- training writes are paused. Compare all columns. No identifiers are returned.
-- Ordered per-row hashes keep the output constant size even with long histories.
select 'lesson_results' as history, count(*) as rows,
       md5(string_agg(md5(to_jsonb(t)::text), '' order by user_id, lesson_id)) as fingerprint
from public.user_lesson_stars t
union all
select 'active_reviews', count(*),
       md5(string_agg(md5(to_jsonb(t)::text), '' order by user_id, position_id))
from public.user_weak_queue t where deleted_at is null
union all
select 'fixed_reviews', count(*),
       md5(string_agg(md5(to_jsonb(t)::text), '' order by user_id, position_id))
from public.user_weak_queue t where deleted_at is not null and interval_days > 0 and last_accuracy >= 85
union all
select 'removed_reviews', count(*),
       md5(string_agg(md5(to_jsonb(t)::text), '' order by user_id, position_id))
from public.user_weak_queue t where deleted_at is not null and (interval_days <= 0 or last_accuracy < 85)
union all
select 'progress', count(*), md5(string_agg(md5(to_jsonb(t)::text), '' order by user_id))
from public.user_progress t
order by 1;
