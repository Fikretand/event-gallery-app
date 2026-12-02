-- Round 8b (2026-11-30), additive only. The shop sells holders and stands
-- *with the customer's own QR card in them*, so it is tied to an event and
-- its card:
--
-- 1. shop_products.card_x / card_y / card_w: where the card sits on the
--    product photo, as percentages of the photo (left, top, width). The page
--    draws the customer's card there, so they see this product with their
--    card. print_size says how big the card is printed for it ("10 × 15 cm").
-- 2. shop_orders.event_id / event_title: which event the card belongs to.
--    shop_orders.card_image_key: the card as the customer had it when they
--    ordered, a PNG in R2 under shop-orders/<order id>/, for printing.

alter table public.shop_products
  add column if not exists card_x numeric(5, 2) not null default 25 check (card_x between 0 and 100),
  add column if not exists card_y numeric(5, 2) not null default 12 check (card_y between 0 and 100),
  add column if not exists card_w numeric(5, 2) not null default 50 check (card_w between 1 and 100),
  add column if not exists print_size text check (print_size is null or char_length(print_size) <= 40);

alter table public.shop_orders
  add column if not exists event_id uuid references public.events (id) on delete set null,
  add column if not exists event_title text,
  add column if not exists card_image_key text
    check (card_image_key is null or card_image_key ~ '^shop-orders/[0-9a-f-]{36}/[A-Za-z0-9._-]+$');

create index if not exists idx_shop_orders_event on public.shop_orders (event_id);
