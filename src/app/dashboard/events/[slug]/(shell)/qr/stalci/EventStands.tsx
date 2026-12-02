import QRCode from "qrcode";
import { notFound } from "next/navigation";

import { CardStands } from "@/components/card-stands";
import { getUserProfile } from "@/lib/auth";
import { BRAND_HEX } from "@/lib/brand-colors";
import { loadCardShop } from "@/lib/card-shop";
import { getOwnerEventContext } from "@/lib/event-context";
import { eventLinks } from "@/lib/events";
import { getDictionary, localePrefix, type Locale } from "@/lib/i18n/index";
import { readSavedCard } from "@/lib/qr-card-editor/saved-card";
import { formatDate } from "@/lib/utils";

/**
 * The stands with the owner's own QR card in them, and the orders for this
 * event. Its own page, reached from the QR card page's button; only for
 * accounts that can use the shop.
 */
export async function EventStands({ locale, slug }: { locale: Locale; slug: string }) {
  const d = getDictionary(locale).dashboard;
  const { event, user, supabase } = await getOwnerEventContext(slug);
  const profile = await getUserProfile(supabase, user.id);
  const shop = await loadCardShop(locale, user.id, event.id, profile);
  if (!shop) notFound();

  const cardQr = await QRCode.toDataURL(eventLinks(event.slug).uploadUrl, {
    width: 1200,
    margin: 1,
    color: { dark: BRAND_HEX.ink, light: BRAND_HEX.paper },
  });

  return (
    <CardStands
      slug={event.slug}
      card={{
        title: event.title || "Confetti",
        date: event.event_date ? formatDate(event.event_date.slice(0, 10), locale) : null,
        qrDataUrl: cardQr,
      }}
      savedCard={readSavedCard(event.qr_card, event.qr_card_saved_at)}
      shop={shop}
      backHref={`${localePrefix(locale)}/dashboard/events/${event.slug}/qr`}
      backLabel={d.qrCard.page.standsBack}
    />
  );
}
