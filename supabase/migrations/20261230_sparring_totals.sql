-- The output parameters bucket and variant also name columns of the conflict
-- target. Refer to the primary keys by name so PL/pgSQL can resolve the RPCs.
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
set search_path = ''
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
  on conflict on constraint user_rating_sparring_progress_pkey do update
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

revoke all on function public.increment_rating_sparring_progress(integer, integer, integer) from public, anon;
grant execute on function public.increment_rating_sparring_progress(integer, integer, integer)
  to authenticated;

create or replace function public.increment_atomic_rating_sparring_progress(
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
set search_path = ''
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
    raise exception 'invalid Atomic rating sparring bucket' using errcode = '22023';
  end if;

  v_outplayed_delta := least(v_outplayed_delta, v_attempt_delta);

  return query
  insert into public.user_atomic_rating_sparring_progress (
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
  on conflict on constraint user_atomic_rating_sparring_progress_pkey do update
  set
    outplayed = public.user_atomic_rating_sparring_progress.outplayed + excluded.outplayed,
    attempts = public.user_atomic_rating_sparring_progress.attempts + excluded.attempts,
    updated_at = now()
  returning
    user_atomic_rating_sparring_progress.bucket,
    user_atomic_rating_sparring_progress.outplayed,
    user_atomic_rating_sparring_progress.attempts,
    user_atomic_rating_sparring_progress.updated_at;
end;
$$;

revoke all on function public.increment_atomic_rating_sparring_progress(integer, integer, integer)
  from public, anon;
grant execute on function public.increment_atomic_rating_sparring_progress(integer, integer, integer)
  to authenticated;

create or replace function public.increment_variant_rating_sparring_progress(
  p_variant text,
  p_bucket integer,
  p_outplayed_delta integer,
  p_attempt_delta integer
)
returns table (
  variant text,
  bucket integer,
  outplayed integer,
  attempts integer,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_outplayed_delta integer := greatest(0, coalesce(p_outplayed_delta, 0));
  v_attempt_delta integer := greatest(0, coalesce(p_attempt_delta, 0));
begin
  if v_user_id is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  if p_variant not in ('atomic', 'crazyhouse') then
    raise exception 'invalid rating sparring variant' using errcode = '22023';
  end if;

  if p_bucket < 700 or p_bucket > 2500 or p_bucket % 100 <> 0 then
    raise exception 'invalid variant rating sparring bucket' using errcode = '22023';
  end if;

  v_outplayed_delta := least(v_outplayed_delta, v_attempt_delta);

  return query
  insert into public.user_variant_rating_sparring_progress (
    user_id,
    variant,
    bucket,
    outplayed,
    attempts
  )
  values (
    v_user_id,
    p_variant,
    p_bucket,
    v_outplayed_delta,
    v_attempt_delta
  )
  on conflict on constraint user_variant_rating_sparring_progress_pkey do update
  set
    outplayed = public.user_variant_rating_sparring_progress.outplayed + excluded.outplayed,
    attempts = public.user_variant_rating_sparring_progress.attempts + excluded.attempts,
    updated_at = now()
  returning
    user_variant_rating_sparring_progress.variant,
    user_variant_rating_sparring_progress.bucket,
    user_variant_rating_sparring_progress.outplayed,
    user_variant_rating_sparring_progress.attempts,
    user_variant_rating_sparring_progress.updated_at;
end;
$$;

revoke all on function public.increment_variant_rating_sparring_progress(text, integer, integer, integer)
  from public, anon;
grant execute on function public.increment_variant_rating_sparring_progress(text, integer, integer, integer)
  to authenticated;

-- These counters are lifetime totals. A stale snapshot from another tab
-- or device must never lower either value after a successful increment.
create or replace function public.preserve_sparring_totals()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.outplayed := greatest(old.outplayed, new.outplayed);
  new.attempts := greatest(old.attempts, new.attempts);
  return new;
end;
$$;

create trigger preserve_sparring_totals
before update on public.user_rating_sparring_progress
for each row execute function public.preserve_sparring_totals();

create trigger preserve_sparring_totals
before update on public.user_variant_rating_sparring_progress
for each row execute function public.preserve_sparring_totals();
