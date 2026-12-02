import { redirectIfPreferredLocale } from "@/lib/i18n/preference";
import { EventMessages } from "./EventMessages";

export default async function EventMessagesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await redirectIfPreferredLocale(`/events/${slug}/messages`);
  return <EventMessages locale="en" slug={slug} />;
}
