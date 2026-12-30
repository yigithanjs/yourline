-- Read-only staging check after the two progress migrations.
-- Returns one row per failed check. No application or account data is read.
with required_rpcs(signature, constraint_name) as (
  values
    ('public.increment_rating_sparring_progress(integer,integer,integer)', 'user_rating_sparring_progress_pkey'),
    ('public.increment_atomic_rating_sparring_progress(integer,integer,integer)', 'user_atomic_rating_sparring_progress_pkey'),
    ('public.increment_variant_rating_sparring_progress(text,integer,integer,integer)', 'user_variant_rating_sparring_progress_pkey')
), required_triggers(relation, trigger_name) as (
  values
    ('public.course_progress', 'course_progress_forward_only'),
    ('public.user_rating_sparring_progress', 'preserve_sparring_totals'),
    ('public.user_variant_rating_sparring_progress', 'preserve_sparring_totals')
), checks(name, ok) as (
  select 'Course progress has row security', (
    select relrowsecurity from pg_class where oid = to_regclass('public.course_progress')
  )
  union all select 'Course owner policy exists', exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'course_progress'
      and policyname = 'own_course_progress' and 'authenticated' = any(roles)
  )
  union all select 'Course grants',
    has_table_privilege('service_role', to_regclass('public.course_progress'), 'select')
    and has_table_privilege('authenticated', to_regclass('public.course_progress'), 'select')
    and has_table_privilege('authenticated', to_regclass('public.course_progress'), 'insert')
    and has_table_privilege('authenticated', to_regclass('public.course_progress'), 'update')
    and not has_table_privilege('anon', to_regclass('public.course_progress'), 'select,insert,update,delete')
  union all select relation || ' trigger', exists (
    select 1 from pg_trigger where tgrelid = to_regclass(relation)
      and tgname = trigger_name and tgenabled in ('O','A')
  ) from required_triggers
  union all select signature, exists (
    select 1 from pg_proc where oid = to_regprocedure(signature)
      and position('on conflict on constraint ' || constraint_name in lower(prosrc)) > 0
      and has_function_privilege('authenticated', oid, 'execute')
      and not has_function_privilege('anon', oid, 'execute')
  ) from required_rpcs
)
select name as failed_check from checks where ok is not true order by name;
