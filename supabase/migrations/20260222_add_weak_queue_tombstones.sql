-- Add weak-queue tombstones for cross-device conflict-safe removals
-- NOTE: Run in Supabase SQL Editor (manual execution required).

alter table public.user_weak_queue
  add column if not exists deleted_at timestamptz;

create index if not exists idx_user_weak_queue_due_active
  on public.user_weak_queue (user_id, deleted_at, next_review_at);
