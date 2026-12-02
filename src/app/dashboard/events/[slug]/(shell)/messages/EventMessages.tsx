import Link from "next/link";

import { getOwnerEventContext } from "@/lib/event-context";
import { listEventMedia } from "@/lib/events";
import { getDictionary, localePrefix, type Locale } from "@/lib/i18n/index";
import { enrichMediaWithUrls } from "@/lib/media";
import { formatDate } from "@/lib/utils";
import { showsVideoMessagesInGallery, videoMessagesEnabled } from "@/lib/video-messages";

/**
 * Every video message guests left for the hosts, newest first, with a player
 * for each. Approving or deleting one still happens in the Gallery tab
 * ("Poruke" filter); this page is for watching them.
 */
export async function EventMessages({ locale, slug }: { locale: Locale; slug: string }) {
  const l = getDictionary(locale).dashboard.event.layout;
  const { event } = await getOwnerEventContext(slug);
  const settings = event.event_settings;

  const messages = await listEventMedia(event.id, {
    includeHidden: true,
    sourceType: "guest",
    mediaType: "videos",
    sortOrder: "desc",
  })
    .then((items) => items.filter((item) => item.purpose === "message"))
    .then(enrichMediaWithUrls);

  const enabled = videoMessagesEnabled(settings);
  const inGallery = showsVideoMessagesInGallery(settings);
  const settingsHref = `${localePrefix(locale)}/dashboard/events/${event.slug}/settings`;

  return (
    <section>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="app-section-title text-ink">{l.messagesTitle}</h2>
          <p className="mt-1 max-w-xl text-ink-2">{l.messagesBody}</p>
        </div>
        <span className={`chip shrink-0 ${inGallery ? "chip-moss" : ""}`}>
          {inGallery ? l.messagesShownInGallery : l.messagesPrivate}
        </span>
      </div>

      {!enabled ? (
        <div className="notice notice-warning mt-[var(--space-lg)] flex flex-wrap items-center justify-between gap-3">
          <span>{l.messagesOff}</span>
          <Link href={settingsHref} className="btn btn-sm btn-secondary">
            {l.messagesSettingsLink}
          </Link>
        </div>
      ) : null}

      {messages.length === 0 ? (
        <p className="well mt-[var(--space-lg)] px-6 py-10 text-center text-ink-2">{l.messagesEmpty}</p>
      ) : (
        <ul className="mt-[var(--space-lg)] grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {messages.map((message) => (
            <li key={message.id} className="card min-w-0 overflow-hidden">
              {message.previewUrl ? (
                <video
                  src={message.previewUrl}
                  poster={message.thumbnailUrl && message.thumbnailUrl !== message.previewUrl ? message.thumbnailUrl : undefined}
                  controls
                  playsInline
                  preload="metadata"
                  className="aspect-[9/16] max-h-[440px] w-full bg-night object-contain"
                />
              ) : null}
              <div className="space-y-1 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-semibold text-ink">{message.guest_name || l.messagesAnonymous}</p>
                  {message.hidden_at && inGallery ? <span className="chip chip-warning">{l.messagesHidden}</span> : null}
                </div>
                <p className="meta">{formatDate(message.created_at, locale)}</p>
                {message.previewUrl ? (
                  <a href={message.previewUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-quiet -ml-3">
                    {l.messagesOpen}
                  </a>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
