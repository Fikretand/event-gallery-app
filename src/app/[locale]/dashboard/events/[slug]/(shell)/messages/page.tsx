import { EventMessages } from "@/app/dashboard/events/[slug]/(shell)/messages/EventMessages";
import type { Locale } from "@/lib/i18n/index";

export default async function EventMessagesLocalePage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  return <EventMessages locale={locale as Locale} slug={slug} />;
}
