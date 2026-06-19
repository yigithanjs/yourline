-- Scalability indexes for positions filtering/search workloads.

create extension if not exists pg_trgm;

create index if not exists idx_positions_year
  on public.positions (year);

create index if not exists idx_positions_phase_difficulty
  on public.positions (phase, difficulty);

create index if not exists idx_positions_phase_year
  on public.positions (phase, year);

create index if not exists idx_positions_master_name_trgm
  on public.positions using gin (master_name gin_trgm_ops);

create index if not exists idx_positions_opponent_name_trgm
  on public.positions using gin (opponent_name gin_trgm_ops);

create index if not exists idx_positions_opening_name_trgm
  on public.positions using gin (opening_name gin_trgm_ops);

create index if not exists idx_positions_event_trgm
  on public.positions using gin (event gin_trgm_ops);
