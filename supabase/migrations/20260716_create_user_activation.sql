-- Compact launch funnel and marketing preference state.
-- One mutable row per account replaces append-only analytics event rows.

create table if not exists public.user_activation (
  user_id uuid primary key references auth.users(id) on delete cascade,
  account_created_at timestamptz not null,
  try_started_at timestamptz,
  position_completed_at timestamptz,
  signup_started_at timestamptz,
  first_authenticated_at timestamptz,
  returned_day_1_at timestamptz,
  marketing_consent_at timestamptz,
  marketing_consent_version text,
  marketing_consent_source text,
  marketing_consent_withdrawn_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint user_activation_consent_version_length
    check (marketing_consent_version is null or char_length(marketing_consent_version) <= 64),
  constraint user_activation_consent_source_length
    check (marketing_consent_source is null or char_length(marketing_consent_source) <= 64)
);

drop trigger if exists trg_user_activation_set_updated_at on public.user_activation;
create trigger trg_user_activation_set_updated_at
before update on public.user_activation
for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.user_activation to authenticated;

alter table public.user_activation enable row level security;

drop policy if exists user_activation_select_own on public.user_activation;
create policy user_activation_select_own on public.user_activation
  for select using (auth.uid() = user_id);

drop policy if exists user_activation_insert_own on public.user_activation;
create policy user_activation_insert_own on public.user_activation
  for insert with check (auth.uid() = user_id);

drop policy if exists user_activation_update_own on public.user_activation;
create policy user_activation_update_own on public.user_activation
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists user_activation_delete_own on public.user_activation;
create policy user_activation_delete_own on public.user_activation
  for delete using (auth.uid() = user_id);

-- Keep historical rows available for review, but stop the former raw event stream.
revoke insert on public.analytics_events from authenticated;
drop policy if exists analytics_events_insert_own on public.analytics_events;
