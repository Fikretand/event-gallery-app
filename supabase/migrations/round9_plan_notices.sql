-- Round 9 (2026-12-17), additive only. The plan model the owner decided on:
-- galleries close and files are deleted on a schedule (src/lib/plan-rules.ts),
-- and the owner is told by email first. Each email is sent once: this table
-- records it, keyed on who, which notice, and what it is about (the event for
-- One Event, the end of the plan for a photographer, so a later lapse after
-- paying again is told again).
--
-- Written and read only by the service role (the nightly cron).

create table if not exists public.plan_notices (
  user_id uuid not null references public.users (id) on delete cascade,
  kind text not null check (kind in ('plan_ended', 'galleries_closing', 'files_deleting', 'event_closing', 'event_deleting')),
  ref text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, kind, ref)
);

alter table public.plan_notices enable row level security;
revoke all on public.plan_notices from anon, authenticated;
