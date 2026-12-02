-- Round 8c (2026-12-02), additive only. Every shop product gets a small
-- gallery, and the customer's card fits the photographed card exactly:
--
-- 1. extra_image_keys: more photos of the product (R2, shop/<id>/…). The
--    customer sees the first one, then the main photo with their own card in
--    it, then the rest (e.g. "Vaš dizajn ovdje", card photo, sizes).
-- 2. card_h: the card's height on the main photo, in % of the photo, so the
--    box matches a card that is not exactly A-format. Null = A-format from
--    card_w, as before.
-- 3. front_image_key: an optional transparent layer drawn over the customer's
--    card (the holder's ring, clip or wooden base that stands in front of the
--    card in the photo), same size as the main photo.

alter table public.shop_products
  add column if not exists extra_image_keys text[] not null default '{}'::text[],
  add column if not exists card_h numeric(5, 2) check (card_h is null or card_h between 1 and 100),
  add column if not exists front_image_key text
    check (front_image_key is null or front_image_key ~ '^shop/[0-9a-f-]{36}/[A-Za-z0-9._-]+$');

alter table public.shop_products
  drop constraint if exists shop_products_extra_images_limit;
alter table public.shop_products
  add constraint shop_products_extra_images_limit check (cardinality(extra_image_keys) <= 8);
