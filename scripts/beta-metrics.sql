-- Read-only, aggregate only. Milestones are lifetime outcomes for each signup cohort.
select date_trunc('week', u.created_at at time zone 'UTC')::date as signup_week,
  count(*) as accounts,
  count(a.position_completed_at) as trained,
  count(a.returned_day_1_at) as returned_day_1,
  count(*) filter (where exists (select 1 from public.course_progress c where c.user_id = u.id)) as played_course,
  count(*) filter (where exists (select 1 from public.course_progress c where c.user_id = u.id and c.reached = c.total)) as finished_course,
  count(*) filter (where exists (select 1 from public.user_lesson_stars s where s.user_id = u.id and s.attempts > 0)) as played_classic
from auth.users u left join public.user_activation a on a.user_id = u.id
group by 1 order by 1 desc;
