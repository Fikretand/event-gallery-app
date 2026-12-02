-- Round 8 (2026-11-30).
--
-- 1. Video messages become opt-in and private by default.
--    • event_settings.allow_video_messages defaults to false (createEvent also
--      writes false explicitly). Existing events keep what they have.
--    • event_settings.show_video_messages_in_gallery (default false): approved
--      messages appear in the public gallery only when the owner turns this on.
--    • On 2026-11-30 an earlier draft of this change, built on an outdated
--      checkout, was applied to production: it set allow_guest_video's default
--      to false and added show_guest_videos_in_gallery. That default is put back
--      (createEvent always writes the column anyway) and the column is renamed.
--
-- 2. Shop: decoration products the admin buys (e.g. on Temu) and resells to
--    paying customers from their dashboard. Service role only, like
--    partner_offers: pages read and write through server code.

-- 1 ─────────────────────────────────────────────────────────────────────────
alter table public.event_settings
  alter column allow_guest_video set default true;

alter table public.event_settings
  alter column allow_video_messages set default false;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'event_settings' and column_name = 'show_guest_videos_in_gallery'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'event_settings' and column_name = 'show_video_messages_in_gallery'
  ) then
    alter table public.event_settings rename column show_guest_videos_in_gallery to show_video_messages_in_gallery;
  end if;
end $$;

alter table public.event_settings
  add column if not exists show_video_messages_in_gallery boolean not null default false;

-- 2 ─────────────────────────────────────────────────────────────────────────
create table if not exists public.shop_products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 160),
  description text check (description is null or char_length(description) <= 800),
  -- R2 key, always shop/<id>/<file> (checked in code before any signing).
  image_key text check (image_key is null or image_key ~ '^shop/[0-9a-f-]{36}/[A-Za-z0-9._-]+$'),
  -- What was bought: how many pieces and what they cost in total (KM).
  purchased_quantity integer not null default 0 check (purchased_quantity >= 0),
  total_paid numeric(10, 2) not null default 0 check (total_paid >= 0),
  -- What is left to sell, and the price per piece for customers (KM).
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  sale_price numeric(10, 2) not null default 0 check (sale_price >= 0),
  is_active boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shop_orders (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.shop_products (id) on delete set null,
  -- Copied at order time so the order still reads right if the product changes.
  product_name text not null,
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity between 1 and 1000),
  user_id uuid references public.users (id) on delete set null,
  customer_email text,
  note text check (note is null or char_length(note) <= 600),
  status text not null default 'new' check (status in ('new', 'confirmed', 'delivered', 'cancelled')),
  -- True while this order's pieces are taken out of stock_quantity.
  stock_reserved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_shop_products_live on public.shop_products (is_active, sort_order);
create index if not exists idx_shop_orders_status on public.shop_orders (status, created_at desc);
create index if not exists idx_shop_orders_user on public.shop_orders (user_id, created_at desc);

alter table public.shop_products enable row level security;
alter table public.shop_orders enable row level security;
-- No policies and no grants: only the service role reads or writes the shop.
revoke all on public.shop_products from anon, authenticated;
revoke all on public.shop_orders from anon, authenticated;
