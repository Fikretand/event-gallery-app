-- Round 8e (2026-12-02), additive only. Stand orders get delivery and
-- payment: cash on delivery or card through Whop, 12 KM delivery either way.
--
-- payment_method   'cod' (pouzeće) or 'whop' (card, paid at once)
-- payment_status   'unpaid' (cod, or whop not started) → 'pending' (whop
--                  checkout opened) → 'paid' (whop webhook) / 'refunded'
-- shipping_fee     KM, copied at order time
-- ship_*           where the order goes, filled from the profile, editable
-- whop_*           the checkout configuration and the payment it produced

alter table public.shop_orders
  add column if not exists payment_method text not null default 'cod' check (payment_method in ('cod', 'whop')),
  add column if not exists payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'pending', 'paid', 'refunded')),
  add column if not exists shipping_fee numeric(10, 2) not null default 0 check (shipping_fee >= 0),
  add column if not exists paid_at timestamptz,
  add column if not exists whop_checkout_id text,
  add column if not exists whop_payment_id text,
  add column if not exists ship_name text check (ship_name is null or char_length(ship_name) <= 120),
  add column if not exists ship_phone text check (ship_phone is null or char_length(ship_phone) <= 40),
  add column if not exists ship_address text check (ship_address is null or char_length(ship_address) <= 200),
  add column if not exists ship_city text check (ship_city is null or char_length(ship_city) <= 80),
  add column if not exists ship_postal text check (ship_postal is null or char_length(ship_postal) <= 12);

create index if not exists idx_shop_orders_whop_checkout on public.shop_orders (whop_checkout_id);
