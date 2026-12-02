import { redirectIfPreferredLocale } from "@/lib/i18n/preference";
import { EventStands } from "./EventStands";

export default async function EventStandsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await redirectIfPreferredLocale(`/events/${slug}/qr/stalci`);
  return <EventStands locale="en" slug={slug} />;
}
