-- Round 8d (2026-12-02), additive only. "Sačuvaj karticu" in the QR card
-- editor keeps the card on the event, not only in one browser's storage, so
-- it opens on every device and shop orders print the saved card.
--
-- Written only by the service role (saveQrCardAction, scoped to the owner);
-- browsers have no UPDATE on events (revoke_client_event_writes.sql).

alter table public.events
  add column if not exists qr_card jsonb,
  add column if not exists qr_card_saved_at timestamptz;

alter table public.events
  drop constraint if exists events_qr_card_size;
alter table public.events
  add constraint events_qr_card_size check (qr_card is null or pg_column_size(qr_card) <= 4500000);
