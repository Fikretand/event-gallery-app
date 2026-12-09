# CLAUDE.md — Confetti Event Gallery App

_Last updated: 2026-11-07._

---

## 1. PROJECT OVERVIEW

**Confetti** is a private event gallery SaaS deployed on Vercel.

- An event organizer (photographer or couple) creates an event and gets two
  links: a **guest upload URL** (shareable via QR code) and a **private
  gallery URL** (PIN-protected).
- Guests upload photos/videos from their phones via QR code — no app, no
  account required.
- The event owner reviews uploads, moderates them, and delivers the curated
  gallery.

**Current state:** Live MVP at **`www.confetti.ba`** (apex 308s to www; the old
`event-gallery-app-rho.vercel.app` still serves production, so earlier links
and printed QR codes keep working). Auth,
event CRUD, guest upload, gallery PIN, media moderation, QR posters, **full
i18n (EN/BS) across dashboard _and_ the inner forms**, **Whop + Payhip
payment integration**, **admin panel** (incl. manual plan activation), and a
**Fabric.js QR card editor** (10 templates, undo/redo, centre snapping,
shapes, draft autosave, mobile layout) are all shipped.

Also shipped: redesigned public gallery (bilingual, photo-tile grid,
portalled full-screen viewer), landing photo mosaic, client-extracted video poster
thumbnails, branded error/404 pages, draft legal pages, and a pre-launch
security pass (scrypt PINs, expiring signed upload grants). On 2026-10-27
the whole site, dashboard and admin included, was redesigned with the
Hallmark skill on the kept brand (§2 Design system). The Three.js footer
loop and the explainer stay in tree, unrendered.

Copy is now event-generic; the data model always was.

**Brand name:** Confetti (`appName` in `src/lib/env.ts`).

**Architecture:**
- Next.js 16 App Router, React Server Components for data-fetching pages
- Supabase for auth + PostgreSQL database (free tier — needs Pro before real
  traffic)
- Cloudflare R2 for object storage via `@aws-sdk/client-s3`
- Server Actions (`src/lib/actions.ts`) for all writes
- `sharp` for image thumbnails (server) + `@resvg/resvg-js` for SVG → PNG of
  QR posters
- `fabric@7` for the in-browser QR card editor
- `pdf-lib` to wrap rasterized cards into A4 PDFs
- No client-side state library — RSCs + simple React state

---

## 2. TECH STACK

| Layer | Technology | Version |
|---|---|---|
| Framework | Next.js (App Router, Turbopack) | 16.1.6 |
| UI | React | 19.2.3 |
| Language | TypeScript | ^5 |
| Styling | Tailwind CSS v4 | ^4 |
| Auth + DB | Supabase (`@supabase/ssr`, `@supabase/supabase-js`) | ^0.9 / ^2.99 |
| Object storage | Cloudflare R2 via `@aws-sdk/client-s3` | ^3.1009 |
| Image processing | `sharp` | ^0.34 |
| SVG → PNG (posters) | `@resvg/resvg-js` | ^2.6 |
| In-browser editor | `fabric` | ^7.4 |
| PDF wrapping | `pdf-lib` | ^1.17 |
| QR code | `qrcode` | ^1.5 |
| ZIP download | `jszip` | ^3.10 |
| Payments | Whop REST API (plain `fetch`, no SDK) | API date 2026-08-14 |
| Testing | Vitest | ^4.1 |
| Linting | ESLint + `eslint-config-next` | ^9 |

**No UI component library.** Tailwind v4 utilities plus a small set of
recipes in `globals.css` (`@layer components`). The design system is locked in
**`design.md`** at the repo root. Read it before touching UI.

**Brand fonts** (TTF in `/public/fonts/poster/`):
- Playfair Display (serif, italic 600 + bold 700, latin + latin-ext)
- Inter (sans, 500, latin + latin-ext)
- JetBrains Mono (mono, 500, latin + latin-ext)

These are loaded server-side by Resvg for the poster API, and client-side via
`FontFace` API in the Fabric editor.

**Design system** (Hallmark redesign, 2026-10-27; see `design.md`):
- **`src/app/tokens.css`** holds every colour, font, radius and shadow as an
  OKLCH `@theme static` token, so each one is also a utility: `bg-paper`,
  `text-ink-2`, `border-rule`, `bg-accent`, `text-moss`, `bg-night`.
  Colours: paper / paper-2 / paper-3 / card, ink / ink-2 / muted, rule /
  rule-2, accent `oklch(54% 0.15 39)` (AA under white) + accent-soft, moss,
  error / warning / success (+ -soft), night for dark chrome. Device tokens
  (titanium, confetti-1..4) serve the hero phone only.
- **`src/app/base.css`** is the scaffold baseline: `overflow-x: clip`,
  focus rings, reduced motion, heading measure, `.app` reset for working screens.
- **`globals.css`** starts with the Hallmark stamp, the critique line and the
  recorded waivers. Keep them as the first lines. After them come the
  recipes: `.btn` + `-primary/-secondary/-quiet/-ink/-danger/-danger-quiet/-sm`,
  `.field`, `.field-label`, `.check-row`, `.card`, `.well`, `.chip-*`,
  `.notice-*`, the type roles (`.display`, `.section-head`, `.title`, `.lead`,
  `.meta`, `.app-title`, `.app-section-title`) and the section rhythm
  (`.section`, `.band`).
- **No literal colours in components.** Where a CSS variable cannot reach
  (QR generator, Fabric canvas, OG image), the hex lives in
  `src/lib/brand-colors.ts` or `src/lib/qr-card-editor/colors.ts`.
- Rules the redesign enforces, in its words: no eyebrows or tracked
  caps, no middle-dot meta strings, no arrows glued to labels, no emoji icons
  (use `components/ui/icons.tsx`), no card inside a card, no `transition-all`,
  every animation has a reduced-motion fallback.
- Check UI work with `node .claude/skills/hallmark/scripts/sloplint.mjs src`
  (static) or `--render --url http://localhost:<port>/<route>`.

---

## 3. CURRENT STATE — built and shipped

### Auth + accounts
- Signup (email confirmation), login, password reset, sign out
- Two account types: **photographer** (Solo / Pro) and **couple** (One Event)
- Couple dashboard at `/dashboard/couple`; photographer at `/dashboard`
- Admin role with `/admin/users` panel

### Events
- Create, update, list, permanently delete (slug-based routing)
- `event_settings`, `gallery_sections`, cover image
- Lifecycle status: draft / active / expired

### Guest + photographer upload
- Rate-limited guest upload sessions (`upload_sessions` table)
- PIN protection, file validation, R2 presigned URLs
- Photographer direct upload from dashboard
- `POST /api/uploads/confirm` triggers record creation + thumbnail generation

### Gallery
- PIN-protected public view
- Sectioned by `gallery_sections`
- Per-file hide/unhide, soft-delete, restore, permanent delete (all logged in
  `event_activity`)
- Cover image picker
- ZIP batch download via `jszip`
- **Retention** (`src/lib/retention.ts`, tested): a closed One Event gallery
  keeps its files 30 days after access ends, then the nightly cron deletes
  them from R2. Events of photographers who never paid lose theirs 60 days
  after the trial ends. Paying photographers and admins are never touched.
  Dashboards show the same dates as a warning (`RetentionNotice`, red in the
  last 7 days). The purge runs inside `/api/internal/purge-deleted-media`
  (Hobby allows two crons). **`RETENTION_PURGE=on` in Vercel production since
  2026-10-24** (owner's decision: the FAQ and Privacy draft promise this
  deletion, so it must really happen); any other value is a dry run. It logs
  `[retention] {...}` either way, but Hobby keeps runtime logs for one hour, so
  check what is due with a SQL query mirroring `retentionSchedule` instead.

### Live view for the venue screen
- `/[locale]/gallery/[slug]/live` (`live-slideshow.tsx`, data from
  `src/lib/live-slides.ts`, polled from `/api/events/[slug]/live` every 12 s):
  full-screen slideshow for a TV or projector. Pace follows the gallery size
  (`src/lib/live-pacing.ts`, tested): 8 s a photo up to 10 photos, easing
  logarithmically to 4 s at 200+ (30 → 6.5 s, 50 → 5.9 s, 100 → 4.9 s); videos
  play muted up to 20 s; new arrivals play next with a "Novo" badge. The QR
  code is **its own full-screen slide**, not an overlay: it opens the view,
  stands in while the gallery is empty, and returns after every 5 photos
  (10 from ~50, 15 from ~100; after each round when there are fewer), so
  roughly every 30–75 s, and stays 4 s longer than a photo (≥ 10 s). A poll
  that adds photos never restarts the slide on screen. The screen is kept
  awake (Wake Lock). Access is the public gallery's (owner, or open/unexpired/PIN-unlocked).
- The API returns slim slides only (id, kind, signed URL, poster) — never guest
  names, emails or storage keys.
- Guest photos show at once since 2026-11-07 unless the owner turns on
  `event_settings.require_upload_approval` (`guestUploadStartsHidden`); video
  messages always wait. Older wording below describes the approval mode.
- Guest uploads arrive hidden, so by default only approved files show. **Only
  the owner** can tick "show new guest photos before I approve them"
  (`?pending=1`); `isPendingGuestUpload` counts only files hidden at the moment
  they were recorded, never ones the owner hid later on purpose.
- Linked from the event overview ("Prikaz uživo za ekran u sali").

### Guest upload resilience
- `upload-dropzone.tsx` sends in parallel (3 lanes on touch devices, 5 on
  desktop) through `runPool`/`withRetry` in `src/lib/upload-queue.ts` (tested).
- A dropped connection or a stalled transfer (60 s without progress) is retried
  up to 4 times (2 s / 5 s / 10 s); while the phone is offline the file shows
  "Čeka internet" and resumes when the connection is back. 4xx refusals are not
  retried. Verified end to end with Playwright (offline blip, 503, 403).
- `/api/uploads/confirm` is idempotent on the object key
  (`findMediaByStorageKey`), so a retried or replayed confirm never makes a
  second row. A thumbnail that cannot be made no longer fails the confirm.
- **HEIC:** the bundled sharp has no HEVC decoder. The file inputs no longer
  list HEIC, so iOS hands over a JPEG; a HEIC that still arrives (dragged in on
  a computer) is kept as `ready` without a thumbnail. **Still to confirm on a
  real iPhone** that Safari converts.
- **Confirm trusts R2, not the request:** it HEADs the object and records the
  stored size and content type; anything over the event's limit or of a type it
  does not accept is deleted (413/415). Images over 80 MB are kept without a
  thumbnail; a file is given up on after 3 processing starts.
- **"Just sent"** (`upload-dropzone.tsx`): after sending, the guest sees
  thumbnails of their own files ("only you can see these until the host
  approves them") — local object URLs, at most 24, kept for the visit.
- **Duplicate skip** (`src/lib/upload-dedupe.ts`, tested): a file this phone
  already sent to the same event (name + size + lastModified, in localStorage
  per event, ≤ 2000) is skipped with "N already sent – skipped" and a
  "send anyway" button.
- XHR upload, retry policy and video poster extraction live in
  `src/lib/upload-client.ts`, shared with the video message recorder.

### Guest video messages
- Under the photo upload, "Leave a video message" (`video-message.tsx`) opens
  the phone's front camera (`capture="user"`, no recording code). Name is
  required; > 90 s (`MESSAGE_MAX_SECONDS`) is refused in the browser from the
  video metadata. Same presigned path and retry as photos.
- A file is a message because of its key, `events/<id>/guest/messages/…`,
  minted by the session route for `purpose: "message"` and signed into the
  confirm grant (`src/lib/video-messages.ts`, tested). Confirm sets
  `media_files.purpose = 'message'` and accepts only a video there, even when
  the event's guest-video switch is off.
- Since 2026-11-07: at most **20 s** (`MESSAGE_MAX_SECONDS`, `MESSAGE_MAX_MB`
  80 as the server's guard, since duration cannot be checked there), recorded in
  the page with MediaRecorder on the front camera with a countdown and auto
  stop (the `capture="user"` input is the fallback), and **one per phone**
  (localStorage `confetti-message-sent:<slug>`, client-side only).
- Messages arrive hidden like every guest upload. Approved ones get their own
  "Video poruke" block in the public gallery (not in the photo grid, tabs or
  ZIP); the owner has a "Poruke" filter; the live view skips them (silent).
- Setting `event_settings.allow_video_messages`, **off by default since
  2026-11-30** (DB default and `createEvent` both write false); card title/body
  and the gallery heading are in `COPY_FIELDS`.
- **Private by default (2026-11-30):** `show_video_messages_in_gallery`
  (default off) decides whether approved messages reach the public gallery.
  While off, `isMessageHiddenFromGallery` keeps them out of the gallery page,
  `/api/events/[slug]/media`, single and ZIP download, and reports. The owner
  watches them in the event's own **"Video poruke" tab**
  (`(shell)/messages/EventMessages.tsx`, count badge in `EventNav`).
  Migration `round8_video_message_privacy_and_shop.sql` (applied 2026-11-30).

### Admin support and partner offers (2026-11-07)
- **`/admin/support`** (`src/lib/support.ts`, `support-actions.ts`): search
  accounts and events (email, name, title, slug, client), and "Needs a look":
  every event with failed files, files stuck in processing > 15 min, or
  reported photos. The event page shows file health, settings, reports with
  reasons, the owner's recent activity, and fixes: retry processing (resets the
  3-attempt counter, 25 at a time), hide a reported file, dismiss reports,
  extend the gallery by 7/30/90 days (not clamped to the plan; the couple's
  upload window is not reopened), switch guest uploads. Admin user page:
  "Make reset link", a one-time recovery link to send by hand (never open it
  yourself, it signs in as the customer); its events link to the support page.
- **`/admin/partners`** (`src/lib/partners*.ts`, `partner-actions.ts`): partner
  offers with name, headline, text, code, https link, picture (WebP 900 px in
  R2 under `partners/<id>/`, ≤ 5 MB), placements (`create_event`,
  `couple_dashboard`, `photographer_dashboard`), dates in Sarajevo days, order,
  pause. `PartnerOffers` shows the live ones as "Ponuda partnera": one card,
  or a slideshow when there are several (`partner-offer-carousel.tsx`: up to 8
  per page, `sort_order` then age, 7 s per slide, starts at a random offer per
  visitor via `rotateOffers`; holds on hover/focus, hidden tab, reduced motion
  or the pause button; arrows, dots, swipe; slides share one grid cell so the
  page never jumps, and picture-less slides get a name panel when others have
  a picture).
  ⚠ `GET /api/partners/[id]/click` is **unauthenticated**: counts a click
  (`increment_partner_click`, service role only) and redirects only to the
  stored https link of a live offer, otherwise home. Table `partner_offers` is
  service role only (migration `round4_partners_and_approval.sql`, applied
  2026-11-07).

### Shop: the customer's QR card, printed, in a stand (2026-11-30)
- **Not a separate catalogue:** it sells holders and stands **with the
  customer's own QR card from the editor in them**. The owner's words: "ne
  prodajemo nešto skroz deseto, nego spajamo sa ovim što već imamo".
- **`/admin/shop`** (`src/lib/shop*.ts`, `shop-actions.ts`): products the
  owner buys in bulk (e.g. Temu): picture (WebP 900 px in R2 under
  `shop/<id>/`), pieces bought, total paid, pieces in stock, sale price per
  piece, **where the card sits on the photo** (`card_x/y/w`, % of the square
  photo, set with sliders over a live preview; `cardPlacement` clamps it) and
  the printed card size. Cost per piece and profit are computed (`unitCost`,
  `unitMargin`, tested). Orders show the event and the customer's card
  (thumbnail, **"Card PDF for printing"** at the product's print size via
  `/api/admin/shop/orders/[id]/card-pdf` (admin only, `shop-print.ts`,
  A4 when the size is not readable), and "Card PNG").
- **Customers order on the event's stands page** (`/dashboard/events/[slug]/qr/stalci`,
  `card-stands.tsx`, data from `EventStands.tsx` + `src/lib/card-shop.ts`), for
  **every signed-in account**, trial included (`canUseShop`; paid plans and
  admins only until 2026-12-06, when the owner opened it). Each product is drawn with
  the card the browser renders there (this device's draft, else the first
  template) laid over the photo. Ordering renders the card at 1240 px
  (`renderCardImage` ×1) and sends it with the order; `placeShopOrderAction`
  checks plan, event ownership (slug + owner), stock, re-encodes the PNG with
  sharp and stores it at `shop-orders/<order id>/kartica.png`
  (`isOrderCardKey`). **Nothing is charged online**; the owner arranges payment
  and delivery by email. Card drafts live in localStorage, so the order is
  the only server copy of the card.
- **Dashboards** (`ShopSection`) only point there: a card with up to three
  product photos and "Pogledaj sa mojom karticom" (couple: their event;
  photographer: the one active event, else "Otvorite događaj, pa QR
  kartica"), plus the customer's orders. Admins see why it is empty.
- **Orders** move New → Confirmed → Delivered / Cancelled in /admin/shop
  ("Mark done" = Delivered). Open orders are listed first, finished and
  cancelled ones folded below. Edit changes pieces, price per piece and note
  (`updateShopOrderAction`; held pieces follow the change); Delete removes the
  order and its card file and gives held pieces back (`deleteShopOrderAction`).
  Confirming or delivering takes the pieces out of stock, cancelling puts them
  back (`stockChangeForStatus`, tested; `stock_reserved` on the order).
- **Photos per product (2026-12-02, round8c):** the main photo is a
  straight-on shot the customer's card is drawn on; `card_h` gives the card's
  real height (AI-generated cards are not exactly A-format; the customer's
  card is `object-contain` inside that box and the rest of the box takes
  the card's own edge colour (`edgeColor`, tested), on screen and in the print
  PDF, so a dark card never gets paper strips; the photo's own light is
  multiplied over the card at 80 % so it reads as photographed); `front_image_key` is a transparent layer (ring, clip, wooden base)
  drawn over the card; `extra_image_keys` are more photos. Customers see
  `gallerySlides`: extra #1, the card photo, then the rest. The five Temu
  products have "Vaš dizajn ovdje" / card photo / sizes (sizes only from
  Temu's own listings, the owner's rule), made from Google Flow (Nano
  Banana) shots; sources and finished files are in the owner's
  `Desktop/Temu narudzba` folder. Admin form: card height slider, front layer
  upload, extra photos add/remove; uploads are WebP ≤ 1024 px with alpha.
- **Stands page layout (2026-12-02):** each stand is a tile (photo with the
  card, name, price, stock) with **"Pogledaj proizvod"** and **"Naruči"**;
  both open the product in a large dialog (full screen on a phone: gallery
  with thumbnails, description, print size); "Naruči" opens it with the
  order form already unfolded.
- **Delivery and payment (2026-12-02, round8e):** the order form asks for
  pieces, then delivery (name, phone, address, city, optional postal;
  filled from the profile, `readDelivery`, tested), payment, and a note last. **Delivery
  is 12 KM either way** (`SHIPPING_FEE_KM`, `orderTotal`, tested; owner's
  call). Cash on delivery (`cod`): the order arrives as New. Card (`whop`):
  the order is stored as "awaiting payment", then `createWhopShopCheckout`
  (billing.ts) opens a Whop checkout for exactly the order total, an inline
  one-time hidden variant under the product "Confetti – kartica na stalku"
  (found by title or created on first use, `ensureWhopShopProduct`), with
  `metadata.shopOrderId` and no `userId`. The Whop webhook handles any event
  carrying `shopOrderId` before the account code (`shop-payments.ts`):
  `payment.succeeded` marks it paid + confirmed and takes stock, a full
  refund cancels it and gives stock back, everything else is ignored, and
  the account's subscription is never touched (route tests). Unpaid card
  orders are hidden from the customer's lists; admin sees them as "Card:
  awaiting payment". **All WHOP_* env vars are production-only in Vercel**,
  so card payment works only on www.confetti.ba, not on previews.
- **Own design (2026-12-06):** the stands page asks "Koja kartica ide na
  stalak?": the editor's card, or an image the customer made elsewhere (Canva:
  PNG/JPG/WebP, ≤ 25 MB). `src/lib/own-card.ts` draws it in the browser at
  ≤ 2480 px for the order (PNG, JPEG when over 4.8 MB, transparency on white)
  and small for the previews + edge colour; it lives for the visit only. The
  order action re-encodes whatever arrives with sharp, so nothing changed there.
- **Landing section (2026-12-06):** "Vaša QR kartica, odštampana i na
  stolu" between "Dva načina" and pricing: five stand photos with the sample
  card (`public/landing/stalci/*.webp`, from the owner's
  `2-primjer-sa-karticom.jpg`), three steps, **no prices and no ordering**
  (owner's call); ordering is in the dashboard after signup. Copy in
  `landing.stands`.
- **3D stands (2026-12-06):** every stand has a 3D model with the "Vaš
  dizajn ovdje" card in it, **second in the product gallery** (owner's call):
  `withModelSlide` (shop-shared, tested) puts it after the first photo and
  keeps the dialog opening on the card photo. Files in `public/models/stalci/`
  (`<slug>.glb` in metres, `<slug>-poster.webp` as thumbnail and loading
  still); product id → slug in `src/lib/shop-models.ts` (a product without an
  entry has no 3D slide). `stand-model-viewer.tsx` loads three.js only when
  the slide opens (OrbitControls, RoomEnvironment, slow auto-turn until
  touched, none with reduced motion, poster stays without WebGL); it swaps
  the GLB's transmissive acrylic for faint alpha glass, because three's
  transmission blurs the card behind it. Models are made in Blender 5.3 by
  `scripts/stands-3d/stalci.py` (sizes from the Temu "3-dimenzije" photos,
  card size from `print_size`); the owner's copy and renders live in
  `Desktop/Temu narudzba/3d`. A new stand = a builder in that script, then
  the two files and one line in `shop-models.ts`.
- Tables `shop_products`, `shop_orders`: service role only. Migrations
  `round8_video_message_privacy_and_shop.sql` (applied 2026-11-30) and
  `round8b_shop_card_orders.sql` (card placement, event and card on orders; applied 2026-12-02) and
  `round8c_shop_gallery.sql` (extra photos, card height, front layer; applied 2026-12-02).
  No email on a new order yet.

### Lead offer: emails for a discount code (2026-11-17)
- **`/[locale]/popust`** is where the Instagram/TikTok ads land: an email, a
  consent box (its wording is stored with the lead), a honeypot, 6 tries an
  hour per address hash. `utm_source/medium/campaign` from the ad's URL are
  kept as the lead's source. One lead per email; signing up again re-sends the
  code (at most hourly). Not in the sitemap or footer: ad traffic only.
- **Emails via Resend** (`src/lib/email.ts`, plain fetch; `RESEND_API_KEY`,
  `EMAIL_FROM`, `EMAIL_REPLY_TO`). Templates in `src/lib/lead-emails.ts` (bs +
  en, table HTML + text, tested). Rules in `src/lib/lead-sequence.ts` (pure,
  tested): code at once (69 KM), reminder on day 10 if unused, last offer 3
  days before expiry with a further 5 KM off (64 KM), expiry on day 30. Each
  lead stores its own dates at signup, so a settings change never moves a
  promised date. `lead_emails` has unique (lead, kind): a row is claimed
  before Resend is called, so no email goes out twice; failures retry on
  later runs up to 4 tries. Every email has List-Unsubscribe + one-click POST
  (⚠ `POST /api/leads/unsubscribe`, unauthenticated, random 32-char token) and
  a confirm page `/popust/odjava` (one click, so mail scanners can't
  unsubscribe people). Unsubscribing stops emails; the code still works.
- **Daily run** rides on the `process-media` cron, moved to `0 8 * * *`
  (Hobby allows two crons): expire codes, then send what is due, 50 a run.
  `/admin/leads` → "Send due emails now" runs it by hand.
- **Redeeming:** the email button is `/popust/iskoristi?kod=…`, which sets the
  httpOnly `confetti_offer` cookie and sends the person to signup (couple) or
  billing. The billing page's One Event card shows the code applied (old price
  struck) or why not, and has a "Imate kod za popust?" field.
  `resolveOffer()` decides both the shown price and the checkout's Whop plan
  (`WHOP_PLAN_ONE_EVENT_OFFER` 69 KM / `_OFFER_FINAL` 64 KM, hidden plans; see
  WHOP_SETUP.md), so the price shown is the price charged. The checkout puts
  `leadCode` in Whop metadata; the webhook's `payment.succeeded` marks the
  lead redeemed (tested). Prices: `ONE_EVENT_OFFER_BAM` /
  `ONE_EVENT_OFFER_FINAL_BAM` in pricing.ts.
- **`/admin/leads`:** readiness warnings (no Resend key, no offer plans,
  offer off), totals, conversion, revenue through codes, emails sent per kind,
  failures, sources, settings (on/off, valid days, reminder day, last-offer
  days), the list with each email's state and errors, "bought without code"
  (a paying couple account with the lead's email), resend code, delete
  (GDPR), CSV export (`/api/admin/leads/export`, formula-safe).
- Tables `lead_settings`, `leads`, `lead_emails` (migration
  `round5_leads.sql`, applied 2026-11-17), service role only. Privacy draft
  names Resend and the offer emails.
- **Account-aware (2026-11-18).** Every email reads at send time who holds
  the address (`accountForEmail`: none / couple / photographer / paid) and
  says what to do: no account, sign up with this same address (steps, CTA
  "Napravi nalog…"); a one-event account, sign in, the discount is already
  on Plaćanje; a photographer or paid account, a new account with another
  address and the code typed in. `/popust/iskoristi` follows the same split
  (billing if signed in, `/login?offer=1&email=` for an account,
  `/signup?intent=couple&offer=1&email=` for none); login goes on to
  `/dashboard/billing` while the cookie holds a code. Signup goes there only
  when it came through that link (the form posts `offer=1`) and the cookie
  holds a code; every other new account lands on
  `/{locale}/dashboard/events/new` (2026-12-06: a 31-day cookie from an earlier
  visit was sending ordinary homepage signups to billing). `currentOffer()`
  (`offer-current.ts`) is the one place the billing page, the checkout and
  the couple dashboard's "Čeka vas popust" notice get the discount: the
  cookie's code, else the live code made for the account's own email.
  "Ukloni kod" sets the cookie to `none`, which turns both off. The /popust
  page never says whether an account exists (no enumeration); the email does.
- **After-trial offer.** `createTrialOffers` (start of the daily run) makes a
  lead with `offer_type = 'trial'` for each one-event account whose 7-day
  trial ended in the last 3 days unpaid (not admin, no lead for that email
  yet): one email (kind `trial`), the 69 KM offer plan, valid
  `trial_valid_days` (5), no reminder or last offer. Switch and days in
  /admin/leads. Couples only: photographers would need discounted Solo/Pro
  Whop plans. Migration `round6_trial_offer.sql` (applied 2026-11-18).
- **Wedding guide (2026-11-28).** `/bs/vodic/vjencanje` is the web version
  of "Vodič za vjenčanje bez stresa" (content in `src/lib/guide/vjencanje.ts`,
  Bosnian only, `/en/…` redirects; PDF and WebP photos in `public/vodic/`,
  designed outside the repo in `Playground/confetti-vodic`). Its form
  (`guide-form.tsx`, `captureGuideAction`) asks for an email, the wedding
  month (optional) and a separate unticked marketing box. Every request gets
  the guide (`offer_type = 'guide'`, email kind `guide`, `guide-emails.ts`).
  Only with the box: tips on day 2 and 6 (`nurture1/2`) and then the usual
  code emails, timed by `guideSchedule` to the wedding month (code 60 days
  before, last offer 10 days before, valid until the wedding; no month = a
  week of tips, then the /popust schedule). `offer_at` holds when the code
  email goes out; `activeLeadCodeForEmail` ignores a code before then and for
  guide-only leads. An address already on the list gets the guide again and
  keeps what it had. ManyChat (or any DM tool) should only send the link,
  never collect emails. Migration `round7_guide_leads.sql` (the code reads
  `offer_at`/`marketing_consent`) was applied to production on 2026-11-28,
  before this code was merged; the one existing lead got `offer_at = created_at`.
  Not in the sitemap (its tests require every page in both languages); linked
  from the Bosnian footer. **Half open by the owner's choice:** budget,
  calendar, the day after and locations are on the page; the question lists,
  the day plan, the SOS bag and the printables are PDF-only (teaser + a
  `locked` block pointing at the form). Owner's price fact: a seat in a
  Sarajevo venue is at least 70 KM.
- A failed checkout with a code stores Whop's message on the lead
  (`last_checkout_error`, `round5b`), shown in /admin/leads: runtime logs on
  Hobby last an hour. The 2026-11-18 failure was a 401: the production
  `WHOP_API_KEY` had been revoked in Whop; the owner made a new one.

### Lead finder: outreach skill (2026-12-09)
- `.claude/skills/lead-finder/` (`/lead-finder [fotograf|lokacija|planer|par]`), adapted
  from Christopher Thanisch's MIT "lead-finder" skill and translated to Bosnian. Finds
  people who publicly write about the problem Confetti solves, keeps their exact words,
  finds the business contact, drafts one message per lead. Offer, segments, search plan
  and message templates: `references/confetti.md`.
- Working files live in **`lead-podaci/`** (gitignored: personal data, never commit).
  Scripts: `leads.py` (merge, score, export, `ocisti` = delete no-reply leads after 90
  days), `nadji_email.py`, `apify_scrape.py` (`APIFY_TOKEN`), `posalji.py` (SMTP; preview
  unless `--posalji`, 30/day, adds sender + opt-out footer and `List-Unsubscribe`, skips
  `lead-podaci/odjave.txt`, already-mailed, guessed addresses and couples).
- Rules baked in: B2B only by email (photographers, venues, planners, at an address the
  business published); couples are never emailed or DMed, only a public reply, by the owner,
  where they asked; HR/EU by DM until a lawyer says otherwise; nothing is sent without the
  owner's approval per batch. Open for the owner: a separate sending address/subdomain
  (keep Resend's domain clean), partner terms for venues/planners, and a line in the
  Privacy policy about this processing.

### Reports ("Prijavi")
- The public viewer has a report button with a reason (inappropriate /
  private / other). `POST /api/media/[id]/report` — **unauthenticated** —
  needs current gallery access (`canViewGallery`), only accepts files the
  gallery shows (404 otherwise), allows 10 per address per 15 min, and stores
  one report per file and address in `media_reports` (service role only;
  `src/lib/media-reports.ts`).
- The owner sees "Prijavljeno (N)" on the file, "Odbaci prijave" (DELETE on the
  same route, owner only) and a line on the event overview. Nothing is hidden
  automatically.

### Profile
- The picked avatar shows at once ("save the profile to keep it", "keep the old
  one"); JPG/PNG/WebP up to `PROFILE_AVATAR_MAX_MB` checked on pick. The form
  fits 360/390 px phones (grid items had min-content width).

### Dashboard (full i18n EN + BS)
- `/dashboard` — photographer event list + usage cards + trial banner
- `/dashboard/events/[slug]` — event detail + management
- `/dashboard/events/new` — create event
- `/dashboard/profile` — photographer public profile + language preference
- `/dashboard/billing` — current plan + upgrade
- `/dashboard/couple` — couple landing page

Every page exists in both `/dashboard/...` (English default) and
`/[locale]/dashboard/...` (locale-aware) forms — see §6 for the pattern.

### Language preference (persisted)
- `public.users.preferred_locale` column
- Picker in the profile form
- `redirectIfPreferredLocale(suffix)` helper on every non-locale wrapper
  redirects to the user's saved locale on entry
- Action redirects to `?saved=1` on the new locale URL after a save

### QR features
- **Plain QR PNG download** (client-side blob, no API roundtrip)
- **Server-rendered posters** in 4 templates (Minimal Cream / Confetti Burst
  / Polaroid / Editorial) via `GET /api/events/[slug]/qr-poster` — A4 300 DPI
  PNG or PDF. The `qrPosterPicker` UI for these was removed (everything goes
  through the editor now), but the API + presets stay in tree.
- **Fabric.js QR card editor** at
  `/dashboard/events/[slug]/qr-card-editor` — full-screen edit, drag/resize/
  rotate, font picker, bold/italic, colour picker, font-size slider, layer
  reorder, delete, +text, +image, +shapes (rect/circle/line). Undo/redo,
  centre-snap guides, localStorage draft autosave + reset, and a mobile
  layout (bottom sheets). **10 templates** are defined (geometry-guarded by
  `presets.test.ts`), but since 2026-12-02 only **4 are offered**
  (`VISIBLE_PRESET_IDS` in `src/lib/qr-card-editor/presets.ts`: classic,
  arch, botanical, minimal; owner's call). Hidden ones stay so old drafts open.
  "Minimal" is deep green on purpose, so the four are not all cream.
  The event's QR card page reads: card (with a "Pogledaj karticu na stalku"
  button for shop accounts), templates, plain QR. Choosing a template over an
  edited card asks in an in-page `ConfirmDialog`, not `window.confirm`.
- **Saved card (2026-12-02, round8d):** the editor's **"Sačuvaj karticu"**
  stores the card on `events.qr_card` / `qr_card_saved_at`
  (`saveQrCardAction`, owner-only, service role, ≤ 4 MB) besides this
  browser's autosaved draft (now stamped `savedAt`). Every reader (editor,
  QR page, stands page, orders) takes the newer of the two (`pickCard`,
  tested; `useEventCard` on the client), so a card opens on any device.
  Export at A4 300 DPI PNG or PDF.

### Payments — Whop (preferred) + Payhip (fallback)

**Whop** replaced Polar in November 2026 (Polar had technical
problems on the owner's side). `POST /api/billing/checkout` creates a Whop
checkout configuration (plain `fetch`, no SDK) whenever `WHOP_API_KEY` **and**
a plan id for the requested plan are set, and falls through to Payhip /
LemonSqueezy otherwise. Setup, env and test checklist: `WHOP_SETUP.md`.

- The buyer's account id travels in checkout `metadata.userId`; Whop copies it
  onto the payment and the membership, so every event names the exact account.
  Each purchase is stored by its membership id (`mem_…`).
- Webhook: `/api/billing/whop/webhook` (503 until `WHOP_WEBHOOK_SECRET` is
  set, tested in `route.test.ts`). `payment.succeeded` activates; the
  `membership.*` events carry the subscription lifecycle and renewal date (a
  One Event membership only ever activates through them); a `refund.*` that
  has `succeeded` reads the payment back from the API and cancels its
  purchase, unless the refund was partial.
- **Whop's HMAC key is the literal UTF-8 bytes of the `ws_…` secret**, prefix
  included. That is what `unwrapWebhook` in `@whop/sdk` does too; the route
  checks it with `node:crypto` (`verifyWhopSignature`).
- REST reads and the webhook are pinned to `Api-Version-Date 2026-08-14`
  (`WHOP_API_VERSION_DATE`).
- **The buyer pays on confetti.ba**, in Whop's Checkout element embedded in
  `WhopCheckoutDialog` (full screen on a phone). The element mounts from the
  server-made `ch_…` configuration, so `metadata.userId` never comes from the
  page; activation is still the webhook's job. Whop's hosted page is the
  fallback when the element does not load. The element's UI has no Bosnian
  (English), and Apple Pay / Google Pay show only once `www.confetti.ba` is a
  registered payment method domain in Whop.
- Prices are quoted in the currency the active provider charges. One Event is
  **79,00 KM** (`ONE_EVENT_PRICE`); Solo and Pro come from `PLAN_PRICING_BAM`
  — 49 / 39 KM and 99 / 79 KM per month, yearly billing twelve of those at
  once. `planPricingFor()` picks the BAM or EUR table so the plan chooser can
  never quote a price the checkout will not charge.
- After paying, the buyer returns to `/dashboard?paid=1` (couples are
  forwarded to theirs with the flag intact). `PaymentSuccessBanner` reports
  the account's **real** state rather than assuming success: the webhook
  usually lands a beat after the redirect, so until it does the banner says
  "activating" and re-checks the server a few times.

**Polar** (Oct–Nov 2026) is gone: checkout, webhook, `@polar-sh/sdk`,
`POLAR_SETUP.md` and every `POLAR_*` variable. It never had a real customer
(production org `confetti-ba` held only 0 KM test orders). Its one lesson is
kept in `billing.test.ts`: a Standard Webhooks secret can be keyed three
ways, so test the provider's exact derivation against a real delivery.

**Payhip** stays wired as the fallback: One Event (€39, key `6VaFA`) via the
`Payhip.Checkout.open` overlay, webhook at `/api/billing/webhook` with
form-encoded `security_token` verification and email-based user matching.
LemonSqueezy code paths are present but dormant.

### Marketing / public
- Locale-routed marketing pages `/[locale]/...`:
  `/`, `/pricing`, `/for-photographers`, `/for-couples`,
  `/get-started`, `/(auth)/login|signup|signup/verify`,
  `/forgot-password`, `/reset-password`, `/gallery/[slug]`, `/upload/[slug]`
- **Confetti Explainer** — animated portrait-mobile + landscape-desktop story
  on the homepage, using `GalleryAppShell` mock-app screens for the Gallery
  and EventTypes scenes
- **Content pages** (static, both languages, written by hand):
  `/dogadjaji/{vjencanje,rodjendan,krstenje,firmska-proslava,konferencija}`,
  `/kako-funkcionise`, `/pitanja`, `/privatnost-i-sigurnost`. The last one is
  the honest account of what "private gallery" means here — unlisted link,
  optional PIN, expiring media URLs, and the part usually left out: without a
  PIN, whoever holds the link is in. The rules these follow are in §6.

### SEO

- `src/lib/seo.ts` is the only place that builds page metadata.
  `publicMetadata({ locale, path, title, description })` returns the canonical
  URL plus `hreflang` alternates for every language — the site publishes each
  marketing page twice (`/en/...`, `/bs/...`), so without those two copies
  compete with each other. `x-default` points at the English copy, not at `/`,
  because `/` only redirects by `Accept-Language`.
- `privateMetadata()` is the counterpart, and **everything private must use
  it**: dashboards, admin, `/gallery/[slug]`, `/upload/[slug]`, auth screens.
  Those pages carry real people's photographs. `robots.ts` disallows the paths
  too, but a disallowed URL can still be listed if someone links to it — only
  `noindex` keeps it out.
- `robots.ts` and `sitemap.ts` are generated; the sitemap lists marketing
  routes only, each with its language alternates.
- `opengraph-image.tsx` draws the share card with `ImageResponse`, in plain
  Latin text so it renders in the default font everywhere. This is what shows
  when a link is pasted into WhatsApp or Viber, which is how the product
  mostly travels in BiH.
- Titles and descriptions live in `Dict.seo.*` (EN + BS), so search snippets
  are translated like everything else.
- The root `<html lang>` is `"en"` because both languages nest under one root
  layout; `[locale]/layout.tsx` marks the subtree with `<div lang={locale}
  className="contents">`, which is what a screen reader actually reads.

### Analytics and AI search (2026-11-06)

- **Google Analytics 4** (`G-3ZRH50NPCX`, `src/lib/analytics.ts` +
  `src/components/analytics.tsx`, mounted in the root layout). Nothing loads
  before the visitor clicks "Prihvatam" in the consent banner; "Odbijam" is
  one click and clears `_ga` cookies; "Postavke kolačića" in the footer
  reopens it. Runs only on `*.confetti.ba` (previews and local runs send
  nothing; `NEXT_PUBLIC_ANALYTICS_DEBUG=1` turns it on locally).
- **Never measured** (`isTrackedPath`, tested): galleries, upload pages,
  admin, auth, API, and every dashboard page except `/dashboard`,
  `/dashboard/couple` and `/dashboard/billing` (no slug or name in their
  URLs). There the script is not even fetched and `ga-disable-<id>` is set.
  `sanitizeUrl` strips `email`, `code`, `token`, `token_hash`, `next` and
  `name` from every page URL; `/signup/verify` carries the email.
- **Page views are sent by our code.** GA's Enhanced measurement option
  "page changes based on browser history events" must stay **off**, or a
  client-side hop into an event page would leak its URL before the code can
  stop it.
- Events: `cta_click` (any element with `data-track`, e.g. the audience
  buttons, plan buttons, landing route buttons), `sign_up` (the signup action
  sets a 10-minute `confetti_signup` cookie the component reads once),
  `begin_checkout` (billing buttons), `purchase` (payment banner, once the
  webhook has activated the account).
- **Structured data** (`src/lib/structured-data.ts`, `components/json-ld.tsx`):
  Organization + WebSite + WebApplication with every offer from `pricing.ts`
  on the landing page; FAQPage on `/pitanja`.
- **AI crawlers:** `robots.ts` names OAI-SearchBot, ChatGPT-User, GPTBot,
  Claude-SearchBot, Claude-User, ClaudeBot, PerplexityBot, Perplexity-User,
  Google-Extended and Applebot-Extended with the same private disallows as
  `*`. `/llms.txt` (route handler) summarises the product from the dicts,
  prices and limits, so it cannot drift.
- The privacy draft (`legal.ts`, both languages) names Google Analytics as a
  consent-based processor and describes the banner.

### Vercel deployment protection — a trap worth knowing

The project had **Vercel Authentication** (`ssoProtection`) set to
`all_except_custom_domains`. `event-gallery-app-rho.vercel.app` is a
Vercel-assigned domain, not a custom one, so the whole production site was
behind Vercel's login: the edge answered **403** before any request reached a
function. It looked fine in the owner's browser, which carries the Vercel SSO
cookie — but no guest could open an upload or gallery link, and every Polar
webhook delivery was rejected at the edge, which made a run of app-level
"fixes" look ineffective.

Now set to `preview`: previews stay private, production is public. If webhooks
or guest links ever 403 again with nothing in the runtime logs, check this
setting first — a request blocked at the edge never reaches the code, so no
amount of application logging will show it.

### Infrastructure
- `src/middleware.ts` (was the stale `proxy.ts` — already fixed) refreshes
  Supabase sessions on every request
- `outputFileTracingIncludes` in `next.config.ts` pins `/public/fonts/poster/
  **/*.ttf` into the qr-poster lambda bundle
- `serverExternalPackages` lists `@resvg/resvg-js` and `sharp` so Turbopack
  doesn't try to bundle their native `.node` binaries

---

## 4. BUSINESS CONTEXT

**Product:** Confetti — private event gallery with guest photo/video upload
via QR code.

| Customer | Plan | Billing | Use case |
|---|---|---|---|
| Photographer | Solo (39 KM/mo yearly = 468 KM, or 49 KM monthly) or Pro (79 KM/mo yearly = 948 KM, or 99 KM monthly) | Subscription | Photographers managing multiple client events |
| Couple / event host | One Event | 79 KM one-time | One meaningful life event |

**Every price comes from `src/lib/pricing.ts`.** Marketing pages, the dashboard
plan chooser and the Whop catalogue have to agree, so nothing else writes a
number down: `marketing.ts` derives its cards from that table, the yearly total
and the "save 20%" claim are computed rather than typed, and `pricing.test.ts`
fails if a card drifts from the table. Changing a price means editing that file
**and** the amount on the Whop plan.

**Solo and Pro differ in exactly two things** — `SOLO_/PRO_ACTIVE_EVENT_LIMIT`
and `SOLO_/PRO_STORAGE_LIMIT_BYTES`. Nothing else is plan-gated: guest video is
a per-event setting available on every plan, and the homepage spotlight is an
opt-in profile toggle for any photographer. Feature lists say "Everything in
Solo" for Pro rather than inventing a difference. Earlier copy advertised a
cold archive tier and per-plan analytics; neither exists, and both were
removed.

**Event scope** is generic (data model supports any event type — only some
marketing copy still leans wedding-centric).

**Dual market:**
- **BiH:** Bosnian UI, affordable pricing, future physical print products
- **Global:** English, premium SaaS positioning

**Photographer plan limits** (`src/lib/constants.ts`):
- Solo: 5 active events, 100 GB live storage
- Pro: 25 active events, 500 GB live storage

**Couple plan limits:** 1 event, 30-day upload window, 90-day gallery access.

**Trial logic** (`computeTrialState`): 7 days OR 20 photos, whichever first.
Bypassed only for admins and active/trialing subscribers.

---

## 5. NEXT-UP / OPEN WORK

Everything numbered in earlier revisions of this file (bilingual inner forms,
QR-editor undo/redo + drafts + templates + mobile, `.env.example`, function
timeouts, PIN hashing, upload-confirm auth, admin manual activation, video
thumbnails) is **done**. What is genuinely left:

### Blocking launch — owner action, not code
1. **Run pending Supabase migrations** in the SQL editor if not already done:
   `add_billing_columns_to_users.sql`, `add_preferred_locale_to_users.sql`,
   `add_upload_session_id_to_media.sql`. The billing one is not optional —
   without it every payment webhook and the admin "mark as paid" action fail
   silently and paying customers stay on the free trial.
2. **Whop is live in production** since 2026-11-05 (business
   `biz_1nkrffanR1jzik`, see `WHOP_SETUP.md`). Proven end to end on
   www.confetti.ba: a One Event bought with a single-use 100% promo code
   activated a fresh couple account through the production webhook. Left for
   the owner: delete the three Whop test couple accounts (`a92d…`, `a0e8…`,
   `978b…`) from the admin panel, delete the eight `POLAR_*` variables from
   Vercel (no longer read), and watch the first real payout reach the BiH
   bank account. Live plans are tax `exclusive` (Whop ignored `inclusive`);
   BiH buyers see 79.00 BAM, EU buyers may see VAT added unless the
   business's tax settings change. Payhip remains the fallback (the €39
   One Event product works); its Solo/Pro products were never created, and its
   webhook verification assumes a form-encoded `security_token` while the docs
   describe a newer JSON+signature scheme — see
   `src/app/api/billing/webhook/route.ts`.
3. **Supabase free → Pro** before real traffic, mainly for daily backups and
   because free projects pause after a week idle. Photos never pass through
   Supabase (they are served from R2 by signed URL), so its DB size and
   bandwidth grow slowly: about 1 KB per media row.
4. **Legal:** `src/lib/legal.ts` is a reviewed-by-nobody draft. Fill every
   `[bracketed]` placeholder (entity, address, contact email, governing law),
   have a lawyer read it, then delete the `draftNotice` field from each doc so
   the amber banner disappears.
5. **Confirm `APP_SECRET`** in Vercel is a strong random value (the app refuses
   to boot in production without it, but not without a *good* one).

6. **Supabase Auth → "Leaked password protection"**: off; one click, free.
7. **Test accounts** `ficosarajevo21@…`, `ficosarajevo22@…`, `ficosarajevo23@…` still to delete
   (admin panel → delete user does R2 + rows + auth in order), plus a test row
   `zz-selftest` in `guest_upload_rate_limits`. DELETE through the Supabase MCP
   times out waiting for confirmation in the owner's UI.

### Needs eyes on a real device (cannot be checked from CI)
8. Fabric QR card editor (now on dark `night` chrome), video
   poster extraction on a real upload, and the gallery viewer on iOS Safari.
   Also: a video message from a real iPhone and Android (headless Chromium in
   the sandbox cannot decode H.264, so duration/poster were tested with WebM),
   HEIC → JPEG on iPhone, and a report from a phone.

### Code work still open
9. **Real testimonials.** The fabricated ones were removed from every page;
   `marketing-testimonials.tsx` + its data stay in tree so the section can be
   restored once real quotes exist.
10. **Sentry (or similar).** `src/instrumentation.ts` already implements
   `onRequestError` and logs structured context — forwarding it needs an
   account + DSN.
11. **Video duration.** Poster frames are extracted client-side; `duration` is
   not plumbed through and is not displayed anywhere yet.
12. **Streaming ZIP.** `/api/media/download-batch` assembles the archive in
    memory (every original buffered, plus the finished ZIP), so it is capped at
    300 MB per request and tells the user to download in batches above that.
    A real wedding gallery exceeds that. The fix is streaming from R2 into a
    streamed ZIP response, or moving the job off the request path.
13. Email notifications (post-upload, expiry).
14. Physical print product shop (BiH market).

## 6. KEY PATTERNS — please follow

### i18n (dashboard pages)
Mirror the CoupleDashboard pattern:
- `src/app/dashboard/{foo}/{Foo}.tsx` — shared async component that takes
  `locale: Locale` (+ optional `searchParams`) and renders everything via
  `getDictionary(locale).dashboard.foo`.
- `src/app/dashboard/{foo}/page.tsx` — thin wrapper, passes `locale="en"`.
- `src/app/[locale]/dashboard/{foo}/page.tsx` — thin wrapper, awaits
  `params.locale`, passes through.
- Internal links inside the shared component use
  `localePrefix(locale)` from `src/lib/i18n/index.ts` (handles `""` for `en`,
  `/bs` for non-default).
- New strings go in `Dict.dashboard.*` (`src/lib/i18n/index.ts`) + both
  `en.ts` and `bs.ts`. `t()` interpolates `{{name}}` placeholders.

### Dashboard page entry
Non-locale wrappers call `await redirectIfPreferredLocale("/suffix")` first
(from `src/lib/i18n/preference.ts`) so logged-in users with a non-default
preference land on `/{pref}/dashboard/{suffix}` automatically. Locale-prefixed
wrappers trust the URL and never redirect.

### Security guardrails
- **Object keys:** every place that signs, reads or deletes an R2 object with
  service credentials first checks the key with `isEventObjectKey` /
  `isUserAvatarKey` (`src/lib/object-keys.ts`). Row columns are not trusted to
  stay inside their namespace; a new sink must do the same.
- **Browsers write almost nothing directly.** `anon`/`authenticated` have no
  INSERT/UPDATE on `events`, `event_settings` or `media_files` (except
  `media_files.section_id`), and no UPDATE of `users.avatar_url`. Those writes
  go through the service role after the ownership and plan checks in
  `events.ts` / `actions.ts`, always scoped `.eq("owner_user_id", …)`. A new
  writable column means deciding this again, not widening a grant.
- Plan limits and billing state are read with the service role, never through
  the caller's RLS view (the guest-upload quota once read 0 that way).
- Billing webhooks: a product must fit the account type (`planFitsAccount`),
  and only newer events apply (`billingEventDecision`).
- Rate limits count atomically (`increment_rate_limit` RPC); the gallery PIN
  fails closed when the counter cannot be read.
- Admin pages each call `requireAdminPage()`; the layout is not the guard.
- Never expose service-role keys client-side.
- Always validate ownership before any write — `user_id` on events/media.
- Don't trust client-supplied `eventId`, `mediaId`, `slug` without
  `getOwnerEventBySlug` style verification.
- Flag any new unauthenticated API endpoint loudly. Current ones beyond the
  guest pages: guest upload session, upload confirm (signed grant), the
  gallery media/download routes (gallery access), the live view API, and
  ⚠ `POST /api/media/[id]/report` (gallery access + 10/15 min per address),
  ⚠ `GET /api/partners/[id]/click` (redirects only to a live offer's stored
  link), ⚠ `POST /api/leads/unsubscribe` (random per-lead token, can only stop
  that lead's emails) and the `/popust` capture action (honeypot + 6/hour per
  address hash).

### Supabase free-tier ceiling
500 MB DB + 2 GB bandwidth. Media bytes live in R2 and never count against
either; the reasons to move to Pro are backups and the idle pause.

### Content pages (the SEO ones)
`/dogadjaji/[tip]`, `/kako-funkcionise`, `/pitanja`,
`/privatnost-i-sigurnost` all read from `Dict.content` and share
`src/components/content-page.tsx`. Three rules, in order of how much damage
breaking them does:

1. **No city variants, no generated matrix.** Five "wedding gallery in
   Sarajevo / Mostar / Tuzla" pages differing by a place name are doorway
   pages; Google has a name for them and a penalty to match. Five
   hand-written pages that each say something different is the whole point.
2. **Slugs are ASCII**, diacritics transliterated the way people type them
   (`vjencanje`, `rodjendan`), and **identical in both languages** — that is
   what makes the hreflang pair valid.
3. **`sitemap.test.ts` must keep passing.** It asserts no `/gallery`,
   `/upload`, `/dashboard` or `/admin` path is ever listed. The sitemap is a
   request to crawl, and those routes hold people's photographs.

Adding a page means adding it to `Dict.content` in both `en.ts` and `bs.ts`,
to `PUBLIC_PATHS` in `sitemap.ts`, and to `footerLinks` so it is not an
orphan. Adding an event type means only the dict — the route and the sitemap
both derive from that list.

---

## 7. WHAT NOT TO TOUCH

Stable + correct; refactor only if a task explicitly requires it.

- `src/lib/security.ts` — salted **scrypt** PIN hashing (with a backward-
  compatible path for legacy SHA-256 hashes), gallery cookie signing, IP
  hashing, and the expiring HMAC upload-confirm grant.
- `src/lib/rate-limit.ts` — DB-backed limiter + in-memory fallback.
- `src/lib/upload-validation.ts` — file type/size/count guards.
- `src/lib/storage.ts` — R2 client + all presigned URL helpers.
- `src/lib/supabase/` — three clients (browser, server, admin).
- `src/lib/utils.ts` — `slugify`, `formatBytes`, `formatDate`, `cn`,
  `absoluteUrl`.
- `src/lib/env.ts` — env parsing + availability flags.
- `src/lib/i18n/{en,bs,index}.ts` — adding keys is fine; renaming the loader
  or `Dict` shape ripples everywhere.
- `src/components/upload-dropzone.tsx`, `src/components/media-grid.tsx` —
  tested against the full presign → upload → confirm + moderation flow.
- DB schema — never rename tables/columns without a `supabase/migrations/`
  entry.

---

## 8. KEY FILE MAP

```
design.md                            # the locked design system (read first)
.claude/skills/hallmark/             # vendored Hallmark skill (v2.0.0)
video/                               # marketing reels (Kinetograph), separate from the app — see video/CLAUDE.md
src/
├── app/
│   ├── [locale]/                       # Locale-aware mirrors of every
│   │   ├── (auth)/{login,signup,…}     #   user-facing route
│   │   ├── dashboard/{…}
│   │   ├── admin/{…}
│   │   ├── for-photographers, for-couples, pricing, get-started
│   │   ├── privacy, terms              # legal (DRAFT)
│   │   ├── dogadjaji/[tip]             # ── SEO content pages (§6) ──
│   │   ├── kako-funkcionise            #    hand-written, static,
│   │   ├── pitanja                     #    bilingual, no city variants
│   │   ├── privatnost-i-sigurnost      #    how private a gallery really is
│   │   ├── gallery/[slug], upload/[slug]
│   │   └── page.tsx                    # locale-aware landing (ISR 10m)
│   ├── page.tsx                        # English landing
│   ├── layout.tsx
│   ├── globals.css                     # Hallmark stamp + recipes
│   ├── tokens.css, base.css            # tokens (OKLCH) + scaffold baseline
│   ├── robots.ts, sitemap.ts           # generated (+ sitemap.test.ts)
│   ├── opengraph-image.tsx             # share card via ImageResponse
│   ├── error.tsx, global-error.tsx, not-found.tsx   # Branded fallbacks
│   │
│   ├── dashboard/
│   │   ├── page.tsx          → DashboardHome.tsx (shared)
│   │   ├── events/
│   │   │   ├── new/          → NewEvent.tsx (shared)
│   │   │   └── [slug]/
│   │   │       ├── page.tsx  → EventDetail.tsx (shared)
│   │   │       └── qr-card-editor/page.tsx → renders QrCardEditor
│   │   ├── profile/          → DashboardProfile.tsx (shared)
│   │   ├── billing/          → DashboardBilling.tsx (shared)
│   │   └── couple/           → CoupleDashboard.tsx (shared)
│   │
│   ├── admin/{page, users/{page, [id]/page}, layout, admin-sidebar}.tsx
│   │
│   └── api/
│       ├── events/[slug]/{guest-upload-session, photographer-upload-session,
│       │                  media, cover, qr, qr-poster}/route.ts
│       ├── uploads/confirm/route.ts      # signed grant + expiry
│       ├── media/[id]/{toggle-hidden,delete,permanent-delete,restore,
│       │               download,section}/route.ts
│       ├── media/download-batch/route.ts # ZIP
│       ├── qr-card/pdf/route.ts          # editor → PDF wrapper
│       ├── billing/{checkout, webhook, whop/webhook}/route.ts
│       └── internal/{process-media, purge-deleted-media}/route.ts
│
├── lib/
│   ├── types.ts, constants.ts, env.ts, utils.ts
│   ├── events.ts                    # ~1.5k LoC of event + media logic
│   ├── actions.ts                   # All Server Actions
│   ├── media.ts                     # Upload grants + thumbnails
│   ├── storage.ts, security.ts, rate-limit.ts, upload-validation.ts
│   ├── auth.ts, account.ts, marketing.ts
│   ├── seo.ts                       # publicMetadata / privateMetadata
│   ├── object-keys.ts               # R2 key must sit in its row's namespace
│   ├── admin-guard.ts               # requireAdminPage() for every admin page
│   ├── media-reports.ts             # "report inappropriate" (service role)
│   ├── video-messages.ts            # message purpose from the signed key
│   ├── upload-client.ts             # browser PUT + retry + video poster
│   ├── upload-dedupe.ts             # skip files this phone already sent
│   ├── png.ts                       # PNG IHDR size check (QR card PDF)
│   ├── upload-queue.ts              # upload pool + retry/offline wait
│   ├── live-slides.ts               # venue live view data + access
│   ├── pricing.ts                   # the only place a price is written down
│   ├── brand-colors.ts              # hex for QR/canvas/OG, where CSS vars can't reach
│   ├── billing.ts                   # Whop + Payhip + LemonSqueezy helpers
│   ├── billing-status.ts            # plan/status wording, shared w/ client
│   ├── qr-posters.ts                # 4 SVG poster templates
│   ├── qr-posters-render.ts         # Resvg + pdf-lib pipeline
│   ├── qr-posters-fonts.ts          # TTF paths for Resvg
│   ├── qr-card-editor/presets.ts    # 10 card templates (+ presets.test.ts)
│   ├── legal.ts                     # Privacy + Terms content (EN/BS, DRAFT)
│   └── i18n/
│       ├── index.ts                 # Dict, getDictionary, t, localePrefix
│       ├── en.ts, bs.ts             # Translations
│       └── preference.ts            # redirectIfPreferredLocale
│
│   ├── support.ts, support-actions.ts # /admin/support reads + fixes
│   ├── partners.ts, partners-shared.ts, partner-actions.ts # partner offers
│
├── middleware.ts                    # Supabase session refresh
├── instrumentation.ts               # onRequestError → structured logs
│
└── components/
    ├── ui/{button, input, panel, icons, check-icon}.tsx  # icons replace emoji
    ├── site-footer.tsx, auth-screen.tsx, error-screen.tsx
    ├── upload-dropzone.tsx
    ├── live-slideshow.tsx           # full-screen venue live view
    ├── video-message.tsx            # guest records a message for the hosts
    ├── media-grid.tsx
    ├── collapsible-section.tsx      # Gallery manager collapser
    ├── qr-poster-picker.tsx         # Plain QR + "Prilagodi" buttons
    ├── qr-card-editor.tsx           # Fabric.js editor
    ├── event-create-form.tsx, event-settings-form.tsx
    ├── event-lifecycle-panel.tsx
    ├── gallery-sections-manager.tsx
    ├── auth-form.tsx, site-nav.tsx
    ├── dashboard-header.tsx, dashboard-event-list.tsx
    ├── photographer-profile-form.tsx, setup-notice.tsx
    ├── pricing-showcase.tsx, marketing-button-link.tsx
    ├── content-page.tsx             # Breadcrumbs/DocSections/CTA/shell for §6 pages
    ├── explainer/                   # Stage/Sprite scenes + lazy wrapper (parked)
    ├── how-it-works/                # landing step switcher + 4 animated scenes
    ├── hero-animation/              # Three.js QR→camera→wordmark loop (parked, unrendered)
    ├── legal-doc-view.tsx           # Renders a LegalDoc
    └── marketing-testimonials.tsx   # ⚠ fabricated data — render removed
```

---

## 9. RECENT SESSION LOG

Newest first — useful for picking back up.

- **504 MIDDLEWARE_INVOCATION_TIMEOUT (2026-11-27).** A signed-in visitor got
  504 on every page for ~2 minutes. The middleware called
  `supabase.auth.getUser()` on every request, images included (one landing
  load = ~30 calls), with no time limit; after an idle evening Supabase Auth
  (free tier) answered `/user` in 15-29 s ("unable to fetch records: context
  deadline exceeded"), so each call outlived Vercel's 25 s. Anonymous visitors
  were never affected (no session cookie, no call). Now: files (`.webp`,
  fonts, `/_next/…`) skip the middleware via the matcher and an early return,
  the refresh runs only with an `sb-…-auth-token` cookie, and it gives up
  after 3 s (`SESSION_REFRESH_TIMEOUT_MS`, logged as `[middleware] session
  refresh timed out`) and serves the page; pages and actions check the user
  themselves. Supabase Pro (§5.3) removes the small-instance squeeze.

- **Offer by account, after-trial offer, password field (2026-11-18).** See
  §3 "Lead offer". Password fields (signup, login, reset, change) are
  `PasswordInput`: a "Prikaži/Sakrij" button inside the field that never
  takes focus (the phone keyboard stays up), autocorrect and capitals off,
  and while focused the field plus the rules checklist are scrolled above the
  on-screen keyboard using `visualViewport`.

- **Lead offer (2026-11-17).** The owner wants Instagram/TikTok ads to collect
  emails for a discount: 79 → 69 KM for One Event, reminder after 10 days,
  a last offer with 5 KM more off 3 days before the 30-day code expires, all
  tracked from the admin. Built as in §3 "Lead offer". Owner's choices: Resend,
  One Event only, the 30-day schedule, migration applied. Offer plans made by
  the owner in the Whop dashboard ("Hide from store page"): 69 KM
  `plan_jgvxHMzifu6Lu`, 64 KM `plan_jAKWGh20PchEj`, set in Vercel as
  `WHOP_PLAN_ONE_EVENT_OFFER(_FINAL)`. The company key the owner gave this
  session (proxy-injected for api.whop.com) can read products but gets 401 on
  `/plans` reads and writes, and hidden plans are left out of a product's
  `variants`: to read a hidden plan's id, un-hide it for a minute. Owner still
  to do: `RESEND_API_KEY` in Vercel (domain done in Resend) + redeploy, then
  the end-to-end test (sign up on /popust, use the code with a 100% Whop promo
  on top, watch /admin/leads).

- **Favicon (2026-11-17).** The tab still showed Next's default Vercel
  triangle. Now a "C" monogram in Playfair Display bold, paper on ink, with a
  terracotta dot (a piece of confetti): `src/app/favicon.ico` (16/32/48 PNG
  entries, hairlines thickened so the 16 px one reads), `src/app/icon.png`
  (512) and `src/app/apple-icon.png` (180, square corners; iOS rounds them).
  Next links all three from the file convention, no metadata needed. Drawn
  with Resvg from `public/fonts/poster/playfair-bold-latin.ttf`; if the owner
  sends a real logo file, replace these three.

- **Mobile LCP (2026-11-09).** PageSpeed mobile read 90 with LCP 3.6 s and
  FCP 1.1 s; the LCP element is the hero headline. Two causes: `.settle`
  faded the headline in from opacity 0, so Chrome dated LCP from the first
  visible frame, after hydration; and the hero phone's ~150 KB of pictures
  (plus five `<link rel=preload as=image>`) loaded before the headline, which
  Lantern's slow-4G simulation charges to LCP. Fixes: `settle` is a rise only,
  never a fade (don't add opacity back to anything wrapping an LCP element);
  `HeroDevice` sets its image `src`s only after `load` + idle (the story
  already waits for decode); the site's mono font is WOFF2
  (`src/app/fonts/`, 22 KB, was the 58 KB poster TTF). Measured with
  Lighthouse devtools throttling on a local production build, 3 runs each:
  before LCP 3.5–4.0 s, score 80–85; after LCP 2.2–2.5 s (= FCP), 90–92.
  The PSI API answers 429 without a key, so the real report is the owner's.
  The owner's next PSI run read 99. Its leftovers, done the same day:
  **`experimental.inlineCss`** (the 21 KB CSS file blocked first paint,
  ~490 ms; trade-off: Next also repeats the CSS in the RSC payload, so the
  document goes ~25 → ~89 KB gzipped and CSS is no longer cached across
  pages), a 480 w variant for every landing photo with `sizes` matching the
  real layout (rail `clamp(200px,22vw,300px)`, route cards
  `calc(100vw - 32px)` on phones), the hero phone's previews as WebP
  (`gallery-preview/*.webp`, the JPGs removed) and 320 px copies of its two
  guest photos in `public/landing/hero/`. Devtools-throttled Lighthouse:
  LCP 1.1–1.2 s, score 96–98 (was 2.2–2.5 s, 90–92).

- **Round 4: owner's ten points (2026-11-07).** Admin support and partner
  offers (§3). Video messages 20 s, in-page recorder, one per phone. Gallery
  thumbnails 720 px (originals on open and download). Legal pages: no
  placeholders or draft banners, contact `podrska@confetti.ba`. The copy
  editor moved to the event's Postavke (closed `<details>`). Create event is a
  wizard, one question per step (`event-create-wizard.tsx`; PINs in settings).
  One Event guest limit is fixed at 300 MB (`COUPLE_GUEST_UPLOAD_MB`), the
  field shows for photographers only. The owner sees report reasons. Guest
  uploads visible by default with an approval switch; marketing copy swept to
  match. Bug fixed: the owner upload spun on "Šaljem fajlove" because the
  pending state waited on `router.refresh()`. Migration
  `round4_partners_and_approval.sql` applied; advisors show only the intended
  no-policy tables.

- **Analytics + search visibility (2026-11-06).** GA4 behind a consent banner
  on public pages only, conversion events, JSON-LD, named AI crawlers and
  `/llms.txt` (see §3 "Analytics and AI search"). Owner verified the domain
  in Google Search Console. Owner still to do: turn off GA's history-based
  page views, mark `sign_up` and `purchase` as key events, add the site to
  Bing Webmaster Tools (import from Search Console), submit the sitemap there.

- **Polar → Whop** (PRs #1–#3, 2026-11-05). The owner had technical problems
  with Polar and asked for Whop. Polar never had a real customer (production
  held only 0 KM test orders; the "Pro yearly" subscription was in the Polar
  sandbox), so it was removed entirely rather than kept for renewals.
  - **Code:** checkout creates a Whop checkout configuration (plain `fetch`,
    `metadata.userId`, `redirect_url`); `/api/billing/whop/webhook` verifies
    Standard Webhooks keyed on the literal `ws_…` secret. 16 route tests.
  - **Catalogue:** `scripts/whop-setup.mjs` made 3 products and 5 BAM plans
    in the sandbox and in production. Old May-2026 EUR products on the live
    business (no members, no payments) were deleted at the owner's request.
  - **Tested on www.confetti.ba, not a tunnel** (ngrok was too old and
    Defender blocked its update): first with `WHOP_ENVIRONMENT=sandbox` —
    purchase → active, partial refund → unchanged, refund of the rest →
    canceled — then live with a 100% promo code → active.
  - **Bug found by the sandbox test (#2):** Whop's REST API nests the ids its
    webhooks send flat (`payment: { id }`, `plan: { id }`, `membership: { id }`,
    `plan_id` vs `payment_id`, `variant_id`, `membership_id`). The refund
    path read only the flat ones and skipped every refund. Both are read now.
  - **Traps hit:** sandbox API keys lack `developer:manage_webhook` (the
    owner made the webhooks in the dashboard); the live key cannot read
    `/accounts/me` (`--account biz_…`); one-time memberships report
    `completed`; promo `amount_off` is a fraction (1 = 100%). The API key was
    once pasted into `WHOP_WEBHOOK_SECRET` — the `signature rejected` log
    prints `secretHead`, so `apik_` instead of `ws_` shows it immediately.
    Whop retries failed deliveries for ~3 days, so a fixed secret plus a
    redeploy recovered the purchase without buying again.
  - Secrets never went through chat: the owner put both keys into
    `.env.local` and Vercel; the script writes sandbox ids to `.env.local`
    and only prints production ids.

- **Hallmark redesign, whole site** (`18846ad`…, branch
  `claude/awesome-wright-gug3wk`). The owner asked to install
  `Nutlope/hallmark` and redesign everything with it, dashboard and admin
  included, keeping the brand (paper / ink / terracotta, Playfair + Inter +
  JetBrains Mono). The skill is vendored in `.claude/skills/hallmark`. Done in
  five commits:
  1. **System:** `tokens.css`, `base.css`, recipes in `globals.css` and `design.md`.
  2. **Landing:** a Stage hero beside the phone, steps, mosaic, audiences,
     pricing, FAQ and a footer mast.
  3. **Marketing, content, legal and sign-in pages:** Banner openings, the
     long pages as documents, and a shared `AuthScreen`.
  4. **Guest pages:** upload, gallery, live view and video message. Only the
     markup changed; the logic is untouched.
  5. **Dashboard, event shell, billing, profile, couple dashboard, admin and
     QR editor chrome.**

  Copy edits are limited to the floor rules. Middle-dot strings became
  commas, glued arrows and the 🎉 emoji are gone, `admin: "Admin"`, and
  `galleryViewer.moreMoments` was dropped from the dict and `COPY_FIELDS`.

  Removed on purpose:
  - the Three.js footer loop;
  - the hero pill (`#how-it-works`);
  - the `confetti-hero.svg` illustration on the auth pages;
  - the pricing eyebrow;
  - the upload page's "Za goste" badge.

  Bug fixed on the way: the couple dashboard header rendered English labels in
  `/bs` (it did not pass `strings`).

  Lint result:
  - `sloplint` on rendered `/bs`, `/bs/pricing` and `/bs/for-couples`:
    0 FAIL, 0 REFLEX.
  - Static run over `src`: the only FAILs are the parked `explainer/*` and
    `marketing-testimonials.tsx`, which are never rendered.

  Waivers, each with its reason, sit in the stamp at the top of
  `globals.css`. `.hallmark/` (lint records, screenshots) is git-excluded.
  No fresh-context finish review was run.

- **Round 3: profile, Guestpix ideas, audit round 2** (`48e84f2`…`07da1f3`).
  Owner's notes: the avatar changed only after saving and the profile page
  was wider than a phone — both fixed (§3 Profile). From the Guestpix
  analysis (`guestpix-analiza.md`): "just sent" thumbnails, duplicate skip,
  reports and video messages (§3). Guestpix's R2 keys carry the guest's name
  and the original filename; ours are random UUIDs, which stays the rule.
  Security audit run-1, everything still open is closed:
  - 3.3 One Event on a photographer account → `planFitsAccount` in both
    webhooks and at checkout.
  - 3.4 owners writing plan-limit columns → event/settings writes moved to the
    service role, then migration `revoke_client_event_writes.sql`.
  - 3.5 guest quota read 0 → usage via service role.
  - 3.6 size/type not bound → confirm HEADs R2 (route test).
  - 3.7 PIN rate limit race → atomic RPC, fail closed.
  - 3.8 schema.sql trigger → hardened baseline; README: run migrations after.
  - 3.9 replayed confirm → unique `storage_key` on top of idempotent confirm.
  - 3.10 trial batch → `trialBatchExceeds`.
  - Leads: admin pages guard themselves, QR PDF refuses PNGs declaring more
    than A4 @ 300 DPI, `safeNextPath` refuses control characters/other
    origins, Polar events ordered (`subscription_event_at`), stuck
    processing capped at 3 attempts, download-batch (done in `b060c22`).
  Migrations applied to production with the owner's confirmation:
  `round3_additive.sql` (2026-10-22, before its code: purpose,
  processing_attempts, allow_video_messages, subscription_event_at,
  media_reports, unique storage_key, `increment_rate_limit`),
  `revoke_client_event_writes.sql` and `revoke_signup_trigger_execute.sql`
  (2026-10-24, after deploy `e51fb0b` was READY). Checked after: browser roles
  keep SELECT/DELETE on events/event_settings; the signup function is
  executable only by postgres/service_role; a rolled-back test showed a
  trigger fires without EXECUTE and signup still creates the profile (role
  from metadata ignored). Supabase advisors 0028/0029 are gone; what remains
  is GraphQL visibility (by design, RLS applies), `media_reports` RLS with no
  policy (intended) and leaked-password protection (owner, §5).
  The one production error seen was a 212-byte corrupt `tiny_test.jpg` on the
  admin's event: recorded, marked failed, upload not lost — as designed.
  Retention purge switched on (2026-10-24) after checking that the FAQ, the
  Privacy draft and `retention.ts` say the same thing (30 days after a One
  Event gallery closes, 60 days after a never-paid trial, paying
  photographers and admins never). Nothing was due that day; the first
  candidates are two couple test events (2027-01-28, 2027-02-28).

- **Security audit fixes + upload resilience + HEIC + live view.** The
  Cloudflare security-audit skill (quick profile, run-1, reports outside the
  repo) confirmed 10 findings. Fixed here, the two **high** ones:
  (1) any account could set its own `users.avatar_url` to another tenant's key
  and have the avatar replace delete that file; (2) an owner could point their
  own `media_files.storage_key` / `thumbnail_key` at another tenant's object
  and download it, or delete it via permanent-delete, event delete or the
  purge. Now every sink checks `object-keys.ts`, the avatar is written only by
  the service role, covers resolve only within their own event, and
  download-batch dedupes ids, caps them at 500 and strips paths from ZIP entry
  names. Both exploits re-run against the fixed code and fail.
  Migration `bind_object_keys_to_owner.sql` (revoke client writes on
  media_files except `section_id`, drop `avatar_url` from the users grant,
  CHECK constraints on key shapes) was **applied 2026-10-22**, after deploy
  `b060c22` was READY and on the owner's confirmation (the old profile save
  wrote `avatar_url` as `authenticated`, hence the order). Verified after:
  browser roles keep only SELECT/DELETE on media_files plus UPDATE of
  `section_id`; `avatar_url` is out of the users grant; all three constraints
  validated. Still open from the audit (medium): One Event bought by a
  photographer activates a paid photographer plan; owners can write plan-limit
  columns (`events`, `media_files.size_bytes`) directly; the guest-upload quota
  reads usage through the anonymous client (always 0); upload size/type are not
  bound to the stored object; the gallery PIN rate limit is non-atomic.
  Also this session: parallel guest uploads with retry/offline resume,
  idempotent confirm, HEIC handling, and the live view (see §3).

- **Retention purge for expired galleries (dry run).** `src/lib/retention.ts`
  holds the rules; `purgeExpiredEventMedia` in `events.ts` applies them
  (≤400 files per run, reuses `permanentlyDeleteMediaById`, logs one
  `media_permanently_deleted` activity per event with
  `metadata.reason = "retention"` — the action column has a CHECK constraint,
  so no new action name). Verified against a local PostgREST mock: dry run
  reports only the expired couple event and the never-paid trial; with
  `RETENTION_PURGE=on` it deletes exactly those rows and a second run does
  nothing. Owner turns it on after reading a real dry-run report. Landing FAQ
  and the Privacy draft (§6) state the rule.
- **Polar → production (`confetti-ba`, 66327521-…).** The generic Polar setup
  prompt was not followed literally: checkout (`/api/billing/checkout`) and the
  webhook (`/api/billing/polar/webhook`, custom Standard-Webhooks verification)
  already existed and were proven in sandbox. Done: four subscription products
  created via the Polar MCP next to the existing One Event (all BAM, Bosnian
  descriptions, spotlight listed for every photographer); the owner put the
  production token and webhook secret into Vercel themselves (never through
  chat); `POLAR_SERVER=production` and the five product ids set. The sandbox
  checkout no longer works from production. Polar approved the org the same
  evening and a 100%-discount One Event test order activated a fresh couple
  account through the webhook (test account `ficosarajevo22@gmail.com`, to be
  deleted from the admin panel). Do not list webhook endpoints through the MCP —
  the response includes their signing secrets. Support mail is Zoho Mail (free,
  EU) on `podrska@confetti.ba`; DNS for confetti.ba is now editable in the
  Globalhost panel (DNS Management activated), though its API timed out on the
  first edits and support added the MX/SPF/DKIM/DMARC records by ticket.
- **UX/a11y audit of the guest path + fixes.** Audited with axe (WCAG 2.2 AA) at
  390 / 1366 px against a local build. Guest pages were rendered with a scratch
  mock of PostgREST + R2, since production is not reachable from the sandbox. Fixes:
  - **Filled buttons** use `--color-accent-strong` `#bf5530` (4.61:1 under white).
    `#e27952` was 2.96:1, which fails AA. The light accent stays for dots, icons
    and large headings.
  - **Mobile fields** are 16 px (unlayered rule in `globals.css`), because iOS
    zooms into anything smaller.
  - **PIN fields** are plain text: a shared PIN typed off a card, and no
    password-manager prompt. There is no numeric keyboard, because owner PINs are
    free text.
  - **Guest upload.** "Choose photos" comes first. Name and PIN are asked in the
    review step. The email field is gone; it was only a fallback label for the
    name. The duplicate info line is removed, and the deadline shows the date
    without the time.
  - **Public gallery.**
    - Copy: "Galerija događaja", "U galeriji: N", and no "Sekcija" eyebrow.
      Sections are `h2`.
    - Controls: tabs with nothing behind them are hidden, and the select ring is
      visible. "Preuzmi odabrano" appears only once something is selected.
    - No empty cover frames, on the PIN screen or in the header.
    - The PIN placeholder says "organizator", not "fotograf".
  - **Signup.** One `h1` (the form heading is `h2`). There is no repeated
    eyebrow, and the mobile card that repeated the intro is gone.
  - **Small fixes.** The header's action group is a `div`, not a second `nav`.
    Footer and standalone links are ≥ 28 px tall, and greys were bumped where
    they failed.
  - **Not done, on purpose:** the 4-class password rule. Supabase enforces the
    same rule server-side (Auth → Password Requirements). Relax it there first,
    then `password-policy.ts`, or the form accepts passwords Supabase refuses.
  - `uploadDropzone.email*`, `galleryViewer.sectionEyebrow` and
    `gallery.privateNoAccess` were dropped from `COPY_FIELDS`, because nothing
    renders them now.
- **Landing copy pass (owner's notes).** Hero: "Svaka uspomena sa vašeg događaja,
  na jednom mjestu." / "Pogledaj fotografije koje inače nikad i ne bi došle do
  tebe." Copy uses the spaced en dash " – ", never "—" (both dicts, QR card
  presets, posters). "Kurirati" → "odobriti/uređivati". "QR prijenos gostiju"
  in marketing copy → "skeniraj i pošalji" phrasing (dashboard controls keep
  "prijenos"). **Krštenje is gone:** the event page is now
  `/dogadjaji/maturalna-vecer` (hand-written, bs + en), `next.config.ts`
  308-redirects `/{en,bs}/dogadjaji/krstenje` there, and the QR card template
  became "Maturalna večer – elegantno" (id `baptism-soft` kept so saved drafts
  load). The line "Fotografov album je savršen. / Ali noć je živjela na još 93
  telefona." is the /for-couples headline (`forCouples.titleAccent`) and the
  landing mosaic title (`galleryBandTitleAccent`). How-it-works text is 2 px
  larger. Pricing cards render prices through `PriceTag` (number big, currency
  small, never wrapped, period on its own line) and Pro's "most popular" badge
  sits on the card edge so its text wraps like Solo's. Spotlight reads
  "Istaknuti fotografi"; the landing FAQ no longer has sign-up CTAs.
- **Hero phone: flat and light (perf fix).** `src/components/hero-device/hero-device.tsx`.
  History: v1 put live HTML on a photo of a hand + iPhone (homography, cut-out
  screen hole) — read as pasted on, rejected. v2 (Claude Design) drew the phone
  in real CSS 3D (5 nested `preserve-3d`, 8 clip-path depth slices, blur filters
  and `backdrop-filter` inside the 3D context, an infinite drift) — on real
  iPhones *and* Androids it opened slowly, dropped images and flashed black.
  Measured with Playwright, production build, 390 px, CPU throttled 6×:
  **v2 ≈ 12.5 fps, ~85 frames >50 ms in 8 s → flat ≈ 54 fps, ~4.** Rules now:
  no `preserve-3d`, no CSS `filter`/`backdrop-filter` in the hero, glow and
  shadow are plain radial gradients, the camera backdrop is a pre-blurred
  1.3 KB WebP (`public/landing/camera-bg.webp`), the screen has
  `contain: layout paint`, the floating cards drift only on ≥1024 px hover
  devices, and entry is a single 500 ms fade-up (`hd-rise`). The phone itself
  (squircle titanium frame, bezel, side buttons, Dynamic Island, sheen) is one
  flat 441×900 box scaled once; the screen is its child. The 12 s screen story
  is unchanged: camera scans the real QR → guest sends 3 photos → notification
  → "hidden until you approve" sheet → 2 approved move into the gallery
  (244→246) → gallery scrolls, tab pill slides; it runs only when decoded, ≥15 %
  visible and the tab is visible; reduced motion shows the frame at 4 s.
  Height `min(560px, 100svh − 190px, 75vw·900/441)` fits a 1366×610 laptop;
  hero wrapped in `overflow-x-clip`. Copy in `landing.heroDevice`. The hero
  pill links to `#how-it-works` (`badgeTag` / `badgeText`). DevTools mobile
  mode runs on laptop hardware — judge hero perf with CPU throttling or a real
  phone, never by eye in DevTools.
- **Landing order: hero → stats → how it works → photo mosaic → who it's for.**
  The three-card feature strip ("Postavi jednom / Gosti šalju odmah / Isporuka
  ostaje privatna") repeated the steps and is gone, with `landing.features` and
  its icons. The mosaic is 7 tiles = exactly 12 cells, so no orphan on the last
  row at 4 or 2 columns.
- **"How it works" rebuilt from a Claude Design handoff** (`How It Works.dc.html`).
  `src/components/how-it-works/how-it-works.tsx`: a step switcher (vertical list
  ≥932 px, numbered dots below) beside a dark stage playing four short scenes —
  event form filling in, guest scanning the real landing QR, uploads approved /
  one blurred one deleted, share sheet → gallery → download, confetti once. Each
  scene is drawn on a fixed 480×380 canvas scaled to the stage; a scene is a list
  of checkpoint times (`SCHED`) and every style is a function of how many have
  passed, so CSS transitions animate and reduced motion jumps to the last frame.
  Autoplay 4.6 s, pauses on click, swipe on the stage, arrow keys between tabs;
  runs only while ≥30 % on screen. On desktop only the active step shows its
  text (0fr→1fr grid row) and the stage's width is capped from `100svh`, so the
  block fits under the sticky nav on a 1366×610 laptop viewport. Copy in `landing.howItWorks` (replaced
  `howItWorksEyebrow`/`howItWorksTitle`/`steps`). Photos are the existing
  `public/explainer/assets` WebPs. Mono labels use the poster JetBrains Mono TTF
  via `next/font/local` (Google Fonts is unreachable from the build sandbox).
- **Landing trimmed.** The "Privatno od početka / QR prijenos / Napravljeno za
  pravu predaju" strip is gone from every page (component + `trustStrip` dict
  deleted) — it repeated the features section. The explainer is hidden behind
  `SHOW_EXPLAINER = false` in `[locale]/page.tsx`; component, scenes and WebP
  assets stay in tree, and its lazy chunk never loads while off. The landing FAQ
  (`marketing.faqs`) now answers what a first-time visitor asks — free to start,
  price, phone-only, guest app, who sees photos, how long, full-quality download,
  after the trial — and every number in it is a `{{placeholder}}` filled from
  `pricing.ts` / `constants.ts` at render. The mockup's QR card is 100 px wide
  with the label wrapped under the code.
- **Smart guides in the card editor** (`src/lib/qr-card-editor/snap.ts`, tested):
  a dragged object snaps its edges/centre to the card centre and to other
  objects' edges/centres, with pink lines between them; rotation straightens
  at every 45° and shows the angle. Template shapes with no fill and no line
  (card-sized frames the presets draw with strokeWidth 0) are no longer
  selectable — they used to catch every click on an "empty" spot.
- **Landing.** Every sign-up CTA is `AudienceCtas` — two named buttons,
  "Nalog za fotografe" / "Nalog za jedan događaj", each with a one-line
  purpose (trial length and price from the constants). The phone mockup has a
  real QR (`QRCode.toString` SVG → /kako-funkcionise) and an in-screen push
  notification (`.phone-notif`). The explainer stuttered on first load: its
  50 JPGs (5.2 MB) decoded mid-animation and the clock jumped over long
  frames. Now WebP (1.7 MB), preloaded + decoded before the clock starts,
  started on idle, frame step capped at 1/30 s; the footer Three.js loop only
  loads near the viewport.
- **Dashboard speed.** Functions pinned to `dub1` (vercel.json) — they ran in
  iad1 while Supabase is eu-west-1. Event pages live under a `(shell)` route
  group whose layout holds the header + menu (`EventShell`, `EventNav`), with
  `loading.tsx` skeletons; `getOwnerEventContext` (React `cache`) shares one
  parallel lookup between layout and page.
- **Editor zoom.** 1× = whole card fits, up to 4×. Only the canvas's CSS box
  grows inside a scrolling stage (`m-auto` child so the top-left never
  clips); the backing store stays 1240×1754, so export and object coordinates
  are untouched — Fabric reads the element's rect + CSS scale on every
  pointer event. Buttons − / % / +, Ctrl+wheel (= trackpad pinch), keys + − 0,
  two-finger pinch (capture-phase listeners on the stage so Fabric never sees
  the second finger), and dragging empty space pans while zoomed (selection
  box is off then). Handles are restyled per zoom so they stay finger-sized.
- **QR card: see it first, edit on a phone.** The menu's "QR kartica" opens
  `/dashboard/events/[slug]/qr` (`EventQr` + `qr-card-overview.tsx`): the card
  as it stands (this device's draft, else the first template), PDF/PNG
  download without entering the editor, template thumbnails (a choice opens
  the editor with `?template=`), and the plain QR. The editor was rebuilt for
  phones: handles sized to the screen (they were drawn at print scale, ~3 px),
  one tool at a time in a strip *below* the card instead of a sheet over it,
  text changed in a field (the canvas text is not editable on touch), and every
  label in Dict (`dashboard.qrCard`). Shared drawing code lives in
  `src/lib/qr-card-editor/render.ts`. The two repos the owner suggested
  (ImageToolbox, burhanrashid52/PhotoEditor) are native Android apps and cannot
  run in a browser; only their interaction patterns were borrowed.
- **Guest-facing texts are editable per event.** `events.custom_copy` (jsonb,
  migration `add_custom_copy_to_events.sql`, applied) holds the owner's wording
  keyed by dictionary path. `src/lib/custom-copy.ts` is the whitelist
  (`COPY_FIELDS`, ~55 fields: gallery, PIN screen, guest page, "closed"
  messages) plus `sanitizeCustomCopy` / `applyCustomCopy`; the public gallery
  and upload pages lay it over the dictionary. Editor: "Tekstovi koje gosti
  vide" on the event's Galerija page. Adding a field = add it to `COPY_FIELDS`
  and label it in `copyEditor.fields` (both languages) — `custom-copy.test.ts`
  fails otherwise, and refuses templated (`{{…}}`) strings.
- **The locked gallery shipped both PIN hashes in its HTML.** The unlock form
  bound the whole event record to the server action, and bound arguments are
  serialised into the page (proven locally). A 4-digit PIN is 10,000 guesses
  whatever the hash. Now only slug + locale are bound, the action loads the
  event itself, and guesses are limited (8 / 15 min per link and address).
  Rule: never `.bind` a DB record into an action on a public page.
- **The event page is three pages.** `EventShell` (sidebar on desktop, sticky
  tabs on mobile) wraps Pregled (`EventDetail`), Galerija
  (`gallery/EventGallery`: upload, sections as chips, files) and Postavke
  (`settings/EventSettings`: form, history, danger zone). Settings save
  redirects to the settings page in the reader's language.

- **Moved to `https://www.confetti.ba`.** Both domains verified in Vercel;
  `NEXT_PUBLIC_APP_URL` switched (production + preview). Nothing in `src/`
  names a host any more — sitemap, canonical/hreflang, OG image, legal pages,
  QR codes and email redirect targets all follow the env var. Owner still to
  do: Supabase Site URL + redirect allow-list, and point Polar's webhook at
  `https://www.confetti.ba/api/billing/polar/webhook` (sandbox now, production
  when going live).

- **Domain bought: `confetti.ba`** (Globalhost, default nameservers). Added to
  the Vercel project with `www.confetti.ba` as primary and the apex 308-ing to
  it. DNS to set in Globalhost's zone once its DNS Manager is enabled (it
  answered "disabled by admin" right after activation):
  `A @ 216.198.79.1` and `CNAME www e0d5e5c3624aff2e.vercel-dns-017.com.` —
  replacing Globalhost's default @/www records, trailing dot kept. When both are
  green in Vercel: `NEXT_PUBLIC_APP_URL=https://www.confetti.ba` (the www form,
  exactly — webhooks do not follow redirects), Supabase Site URL + redirect
  allow-list, and re-register the Polar webhook. `legal.ts` now reads the host
  from that env var, so no code edit is needed.
- `fdce3f3` — TRUNCATE/REFERENCES/TRIGGER revoked from anon + authenticated on
  all public tables and in default privileges (RLS never covered TRUNCATE).
- `5c1cd47` — `/api/internal/process-media` is now scheduled (nightly 03:30),
  accepts cron GET + bearer, recovers rows stuck in "uploaded" *or*
  "processing" older than 15 min, and survives a single bad file. Both
  internal routes authorise via `isInternalRequest` (constant-time).
- `7e6222e` — Reset-password form fully bilingual (action returns codes); three
  verified FAQ answers (inappropriate photo, printing the QR, several QRs).

- `c9f458a` — **Signup let the client choose its own role.** The signup trigger
  read `role` from `raw_user_meta_data`, which anyone can set by calling
  `/auth/v1/signup` directly with the anon key. SECURITY DEFINER, so RLS never
  applied. Proven, then fixed: role is never read from metadata. This is the
  INSERT-side twin of `3fd13c8`. Rule: nothing in user_metadata grants anything.
- `dadc40d` — Admin "delete user" left the public.users row, every event and
  media row, and every R2 object — no trigger or FK links auth.users to
  public.users. Now deletes files, then the profile row, then the auth user.
- `dfe420c` — Signup/reset forms keep their fields after an error (dispatched
  from onSubmit; React resets `<form action>` forms) and show a live password
  checklist. `/auth/confirm` takes `token_hash` for every type (PKCE `code`
  failed across devices) and guards `next`. Bilingual templates in
  `supabase/templates/`. **Email confirmation is OFF today** — every account
  was confirmed without a mail. Turn it on only in the order in
  `supabase/templates/README.md`: custom SMTP first, because Supabase's built-in
  sender refuses every address outside the project team.
- Test accounts removed; only the admin remains (3 events, 18 files). Two test
  files are orphaned in R2 under `events/c3ee4578…/` and `events/8cf10fce…/`.

- `cce3caa` — **The gallery window was sold but never enforced.** `canViewGallery`
  checked the PIN and nothing else, so the three media APIs kept serving a guest
  who had been let in once, long past the 90 days on the pricing page — the
  "expired" panel was a page, not a rule. The check now sits inside
  `canViewGallery` and covers all three routes; owners short-circuit on ownership
  first and keep their own files. The owner upload route gained the expiry and
  30-day-window guards the guest route always had. And `updateEventAction` passed
  `undefined` to `validateCoupleExpiry`, so every settings save discarded what the
  couple typed and reset them to the full 90 days — that helper moved to
  `events.ts` beside its siblings, because `actions.ts` is "use server" and cannot
  export a sync function, which is why the wrong argument went untested.

- `ccf43c6` — Copy that did not match the code. "Prvi događaj je besplatan" was
  on all sixteen content pages while the trial is 7 days **or** 20 photos;
  `TRIAL_EVENT_LIMIT` was defined and never read, so the "1 event" claim went
  with it. The homepage's "100%" privacy stat contradicted the FAQ two pages
  over and is now "0 public galleries". `pricingUi.trialNote` was typed and
  never rendered — it is now the one place this is written down, and the two
  strings that bypassed i18n read from it.
- `d26aac0` — **The One Event product was being given away.** The trial check
  *and* the storage quota on the guest-upload route both sat inside
  `if (accountType === "photographer")`, so a couple's guests were subject to
  neither: sign up free, print the QR, collect photos up to 100 GB, for ever.
  Removing the condition is the whole fix — `computeTrialState` already returns
  "none" for a paid account, so paying customers are unaffected.
- `3fd13c8` — **Any account could make itself an admin.** The UPDATE policy on
  `public.users` had no `WITH CHECK`, and Postgres then reuses `USING`, which
  constrained only `id`. With a table-wide UPDATE grant and the public anon key,
  `PATCH /rest/v1/users?id=eq.<own uid> {"role":"admin"}` worked. Proven against
  the live database, then fixed with a column-scoped grant (the twelve profile
  fields the settings form writes). Every privileged write already went through
  the service role, so nothing the app does was narrowed.

- `3be508b` — Eight hand-written content pages in both languages: five event
  types under `/dogadjaji/[tip]`, plus `/kako-funkcionise`, `/pitanja` and
  `/privatnost-i-sigurnost`. All static; sitemap now 30 URLs and derives its
  event-type entries from the same dict list the routes do. `sitemap.test.ts`
  guards the one thing that must never happen — a `/gallery` or `/upload`
  path appearing in the crawl invitation. See §6 for the rules these follow.
- `35755b7` — Signed media URLs rounded to a 15-minute signing window, so a
  gallery photo is cacheable instead of re-downloaded on every page view.
- `adec7cb` — **Guest photos were on a permanent public R2 URL** —
  unsigned, unexpiring, unrevokable — while the upload page promised guests
  the opposite. Fixed by clearing `R2_PUBLIC_BASE_URL` (the code already
  falls back to signed URLs everywhere) and disabling the r2.dev domain.
- `b1e7350` — Bosnian is the published language: `primaryLocale = "bs"` drives
  `x-default` and the `Accept-Language` fallback, while `defaultLocale` stays
  `"en"` for unprefixed routing. Landing page became ISR (10m).
- `699f217` — SEO foundation: `src/lib/seo.ts` (`publicMetadata` /
  `privateMetadata`), generated `robots.ts` + `sitemap.ts`, `X-Robots-Tag`
  headers on every private path, translated titles in `Dict.seo`.
- `76fe0e0` — `src/lib/pricing.ts` is now the only place a price is written
  down, in the currency the active provider actually charges.
- `61c2a55` — Admin panel stopped labelling couples with a photographer tier.
- _(earlier this session)_ — Polar checkout + signature-verified webhook, **proven end
  to end in sandbox**: click → hosted checkout → `order.created` +
  `order.paid` → `users.subscription_status = 'active'`, `provider = 'polar'`,
  order id stored. The account was matched by `metadata.userId`, not by email.
  Getting there also fixed three unrelated faults that each looked like the
  payment bug: Vercel Authentication blocking the whole site at the edge, the
  four billing columns never having been created, and the SDK's signature
  helper being unusable against Standard Webhooks endpoints.
  Checkout route prefers Polar and falls back to Payhip; the couple checkout
  button is provider-aware and fully bilingual (incl. the One Event feature
  list); One Event shows 79,00 KM when Polar is live.
  Refund verified the same way: `order.refunded` → 200 → `canceled`.
  **Vercel is currently pointed at the Polar sandbox** — `POLAR_SERVER=sandbox`,
  sandbox token, sandbox webhook secret, and sandbox ids for all five products
  (each env var carries a comment saying so). The sandbox org `confetti` holds
  One Event plus Solo/Pro monthly and yearly, all in BAM.
  Production so far has only One Event, `18348a4c-3bec-4da7-8792-4b7dcbdf4f42`,
  and its webhook endpoint is disabled in Polar after the run of 403s. Going
  live means creating the four subscription products there, switching every
  `POLAR_*` var back together, and re-enabling that endpoint.
- `c76ccb1` — Rule-of-React repairs; lint clean.
- `a1ee86a` — ZIP download memory ceiling (no more OOM on big galleries).
- `c87ef08` — Presigned URLs were expiring mid-upload and mid-gallery; editor
  history/draft memory bounded.
- `ee86269` — 7 event-type card templates (10 total), rect/circle/line
  primitives in the editor, `presets.test.ts` geometry guard; dropped the
  ignored `eventSlug` option on `resolveAccountRedirect` + the redundant
  per-login events query it forced.
- `aaf4737` — Client-extracted video poster thumbnails (presigned thumb slot,
  best-effort `<video>`+`<canvas>` capture, grid renders the poster).
- `a0e7d41` — Branded error/404 pages + `onRequestError` logging.
- `063e6b4` — Pre-launch hardening: scrypt PINs (legacy-compatible), expiring
  upload grants + event/source derived from the signed key, fabricated
  testimonials removed, `.env.example`, 60s media-route timeouts.
- `e07c39c` — Draft Privacy + Terms pages (EN/BS) wired into the footer.
- `4731e39` — Three.js hero loop in the footer CTA (lazy, transparent).
- `c379214` — Lazy-load the explainer to shrink first-load JS.
- `cddf88f` — Confetti Explainer Mobile remix ported from Claude Design.
- `98bfbc0` — Landing photo mosaic band.
- `3188c38` — Remaining dashboard forms translated (EN/BS).
- `90b26a8` — Bilingual create-event form + illustrated banner.
- `2492c73` / `cfe5a8c` — Gallery UX pass: warm copy, bilingual viewer, photo
  tiles, mobile grid; viewer portalled to `<body>` so it fills the screen.
- `1dd9714` — QR editor: undo/redo, centre snapping, draft autosave, mobile.

- `f4f40a2` — Editor centering fix (originX='center' for textAlign='center'
  text) + setZoom-based scaling + safe export (save/restore zoom around
  high-res render) + presets charSpacing converted from SVG-px to Fabric
  1/1000em.
- `389e885` — Editor canvas fit-to-stage via `ResizeObserver`; font picker
  (Playfair / Inter / JetBrains Mono) + B / I toggles; QR poster picker
  simplified to two buttons + hint.
- `3fa61bc` — Fabric.js QR card editor v1 (route, presets, full editor UI,
  `/api/qr-card/pdf` wrapper).
- `291adbe` — Stat cards locked to permanent 2-col grid; gallery manager
  wrapped in `<CollapsibleSection>` (12-item threshold, soft fade);
  recent-activity panel inside native `<details>`.
- `b3661b5` — Mobile explainer scenes rebuilt around `GalleryAppShell`.
- `1c7ec30` — Stat-card layout, removed broken header EN/BS switcher, saved
  banner survives the locale-flip redirect.
- `837ee3c` — Persisted dashboard language preference (migration + profile
  picker + `redirectIfPreferredLocale`).
- `ec31ab2` — Bilingual dashboard (option C) — five pages refactored to
  shared async components.
