-- Positions table schema for Supabase

create table if not exists public.positions (
  id text primary key,
  fen text not null,
  position_context text,
  starting_eval double precision not null,
  difficulty integer not null,
  year integer,
  event text,
  result text,
  phase text not null,
  opening_eco text,
  opening_name text,
  master_name text not null,
  master_title text,
  opponent_name text not null,
  player_color text not null,
  full_game_pgn text,
  conclusion text,
  tags text[] not null default '{}',
  master_line jsonb not null,
  common_mistakes jsonb,
  constraint positions_player_color_check check (player_color in ('white', 'black')),
  constraint positions_phase_check check (phase in ('opening', 'middlegame', 'endgame'))
);

create index if not exists idx_positions_difficulty on public.positions (difficulty);
create index if not exists idx_positions_phase on public.positions (phase);
create index if not exists idx_positions_master on public.positions (master_name);
create index if not exists idx_positions_tags on public.positions using gin (tags);

alter table public.positions enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'positions' and policyname = 'positions_select_all'
  ) then
    create policy positions_select_all
      on public.positions
      for select
      using (true);
  end if;
end$$;
