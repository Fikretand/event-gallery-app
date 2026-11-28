-- Round 7 (2026-11-28), additive only: the wedding guide as a lead source.
--
-- Someone downloads "Vodič za vjenčanje" on /vodic/vjencanje. They always get
-- the guide by email (kind 'guide'). Only if they also ticked the separate
-- marketing box do they get two tips (kinds 'nurture1', 'nurture2') and the
-- same discount code as /popust, timed to the month of their wedding.
--
-- New columns:
--   offer_type 'guide'  – a lead from the guide page
--   event_month         – the first day of the month they marry in (nullable)
--   marketing_consent   – false: the guide only, nothing else is ever sent
--   offer_at            – when the code email ('welcome') goes out; until then
--                         the code is not shown anywhere (also not applied on
--                         its own at checkout). Existing rows: their signup time.

alter table public.leads
  add column if not exists event_month date,
  add column if not exists marketing_consent boolean not null default true,
  add column if not exists offer_at timestamptz;

update public.leads set offer_at = created_at where offer_at is null;
alter table public.leads alter column offer_at set default now();
alter table public.leads alter column offer_at set not null;

alter table public.leads drop constraint if exists leads_offer_type_check;
alter table public.leads add constraint leads_offer_type_check check (offer_type in ('lead', 'trial', 'guide'));

alter table public.lead_emails drop constraint if exists lead_emails_kind_check;
alter table public.lead_emails add constraint lead_emails_kind_check
  check (kind in ('welcome', 'reminder', 'final', 'trial', 'guide', 'nurture1', 'nurture2'));
