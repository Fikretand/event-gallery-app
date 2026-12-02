import { EventStands } from "@/app/dashboard/events/[slug]/(shell)/qr/stalci/EventStands";
import type { Locale } from "@/lib/i18n/index";

export default async function EventStandsLocalePage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  return <EventStands locale={locale as Locale} slug={slug} />;
}
