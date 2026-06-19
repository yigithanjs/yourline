-- Separate private Rating Sparring player pools by chess variant.
-- NOTE: Run in Supabase SQL Editor before enabling Atomic Rating Sparring.

alter table public.rating_sparring_pools
  add column if not exists variant text not null default 'standard';

alter table public.rating_sparring_pools
  drop constraint if exists rating_sparring_pools_pkey;

alter table public.rating_sparring_pools
  add constraint rating_sparring_pools_pkey primary key (variant, bucket, username);

drop index if exists public.idx_rating_sparring_pools_bucket;

create index if not exists idx_rating_sparring_pools_variant_bucket
  on public.rating_sparring_pools (variant, bucket);
