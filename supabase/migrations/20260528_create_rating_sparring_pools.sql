create table if not exists public.rating_sparring_pools (
  bucket integer not null,
  username text not null,
  source text not null default 'lichess-rating-pools-2026-03-500k',
  created_at timestamptz not null default now(),
  primary key (bucket, username)
);

alter table public.rating_sparring_pools enable row level security;

revoke all on public.rating_sparring_pools from anon;
revoke all on public.rating_sparring_pools from authenticated;

create index if not exists idx_rating_sparring_pools_bucket
  on public.rating_sparring_pools (bucket);
