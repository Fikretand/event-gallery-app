import { redirect } from "next/navigation";

import { DashboardHeader } from "@/components/dashboard-header";
import { CheckIcon } from "@/components/ui/check-icon";
import { getAccountTypeForUser, getRequiredUser, getUserProfile } from "@/lib/auth";
import {
  getWhopMembership,
  hasPaidAccess,
  hasPayments,
  hasWhop,
  ONE_EVENT_PRICE,
  planFromWhopPlan,
  planPricingFor,
  type WhopMembershipInfo,
} from "@/lib/billing";
import { computeTrialState, countUserMediaFiles } from "@/lib/events";
import { env, hasSupabase } from "@/lib/env";
import { getDictionary, localePrefix, t, type Locale, daysWord } from "@/lib/i18n/index";
import { OfferCodeBox } from "@/components/lead/offer-code-box";
import { formatEmailDate } from "@/lib/lead-emails";
import { OFFER_FULL_PRICE_BAM } from "@/lib/lead-sequence";
import { currentOffer } from "@/lib/offer-current";
import { formatBam } from "@/lib/pricing";
import { formatDate } from "@/lib/utils";
import { BillingPlans } from "./billing-plans";
import { SubscriptionActions } from "./subscription-actions";
import { CoupleCheckoutButton } from "./couple-checkout-button";

export async function DashboardBilling({
  locale,
  searchParams,
}: {
  locale: Locale;
  searchParams?: { success?: string; checkout?: string; status?: string; manage?: string };
}) {
  const d = getDictionary(locale).dashboard;
  const b = d.billing;
  const prefix = localePrefix(locale);

  if (!hasSupabase) redirect(`${prefix}/dashboard`);

  // Back from an off-site step of the embedded checkout (3D Secure, a bank
  // page): Whop appends `status`. Anything but a failure goes to the
  // dashboard's "activating" banner, which waits for the webhook rather than
  // trusting this URL; a failure stays here to say no money was taken.
  const checkoutFailed =
    searchParams?.checkout === "1" && (searchParams.status === "failed" || searchParams.status === "canceled");
  if (searchParams?.checkout === "1" && !checkoutFailed) redirect(`${prefix}/dashboard?paid=1`);

  const { user, supabase } = await getRequiredUser();
  const accountType = await getAccountTypeForUser(supabase, user.id, user.user_metadata?.account_type);

  const isCouple = accountType === "couple";
  const [profile, photosUsed] = await Promise.all([
    getUserProfile(supabase, user.id),
    countUserMediaFiles(user.id),
  ]);

  const isAdmin = profile?.role === "admin";
  // past_due still counts: the plan keeps working while Whop retries the card.
  const isActiveSub = profile ? hasPaidAccess(profile.subscription_status) : false;
  const isPastDue = profile?.subscription_status === "past_due";
  const currentPlan = profile?.plan_tier === "pro" ? "pro" : "solo";

  // The running Whop membership: which cycle it bills on, when it renews or
  // ends, and a downgrade waiting for the renewal. Read fresh; never fatal.
  let membership: WhopMembershipInfo | null = null;
  if (
    !isCouple &&
    isActiveSub &&
    hasWhop &&
    profile?.subscription_provider === "whop" &&
    profile.subscription_external_id?.startsWith("mem_")
  ) {
    membership = await getWhopMembership(profile.subscription_external_id).catch(() => null);
  }
  const membershipPlan = planFromWhopPlan(membership?.planId);
  const currentCycle = membershipPlan && membershipPlan.cycle !== "one_time" ? membershipPlan.cycle : null;
  const scheduledPlan = planFromWhopPlan(membership?.scheduledPlanId);
  const canManage = !isCouple && profile?.subscription_provider === "whop" && Boolean(profile?.subscription_external_id);
  const periodEnd = membership?.currentPeriodEnd ? formatDate(membership.currentPeriodEnd, locale) : null;
  const subscriptionNote = !periodEnd
    ? null
    : membership?.cancelAtPeriodEnd
      ? t(b.cancelsOn, { date: periodEnd })
      : scheduledPlan && scheduledPlan.plan !== "couple"
        ? t(b.scheduledSwitch, { date: periodEnd, name: scheduledPlan.plan === "pro" ? "Pro" : "Solo" })
        : t(b.renewsOn, { date: periodEnd });
  const trial = profile
    ? computeTrialState(profile.created_at, profile.plan_tier, photosUsed, profile.role, profile.subscription_status, { externalId: profile.subscription_external_id, endedAt: profile.subscription_event_at })
    : null;

  if (isCouple && isActiveSub) redirect(`${prefix}/dashboard/couple`);

  // Whop is preferred for the One Event purchase when its plan is set up;
  // otherwise fall back to the legacy Payhip overlay.
  const oneEventProvider = hasWhop && env.whopPlanOneEvent ? "whop" : "payhip";
  // A lead's discount code (src/lib/leads.ts) works through Whop only. The
  // same currentOffer() decides the checkout's plan, so this price is the one
  // charged. It also finds the code made for this account's own address.
  const offer = isCouple && oneEventProvider === "whop" ? await currentOffer(user.email) : null;
  const oneEventPrice = offer?.ok ? formatBam(offer.priceBam) : ONE_EVENT_PRICE[oneEventProvider];
  const leadStrings = getDictionary(locale).leadOffer;
  const offerApplied = offer?.ok
    ? t(leadStrings.codeApplied, {
        code: offer.lead.code,
        price: formatBam(offer.priceBam),
        full: formatBam(OFFER_FULL_PRICE_BAM),
        date: formatEmailDate(offer.lead.expires_at, locale),
      })
    : null;
  // Photographer plans follow whichever provider will take the payment.
  const subscriptionProvider = hasWhop && env.whopPlanSoloMonthly ? "whop" : "payhip";
  const { pricing: planPricing, currency: planCurrency } = planPricingFor(subscriptionProvider);

  const planLabel = isCouple ? b.oneEvent : currentPlan === "pro" ? "Pro" : "Solo";
  const status = (() => {
    if (isAdmin) return { label: b.planLabelAdminNote, tone: "moss" as const };
    if (isPastDue) return { label: b.pastDueLabel, tone: "red" as const };
    if (isActiveSub) return { label: t(b.planLabelActive, { plan: planLabel }), tone: "moss" as const };
    if (trial?.status === "active")
      return {
        label: t(b.trialActiveLabel, {
          days: String(trial.daysLeft),
          unit: daysWord(trial.daysLeft, locale),
        }),
        tone: "accent" as const,
      };
    if (trial?.status === "expired") return { label: b.trialExpired, tone: "red" as const };
    return { label: b.freeTrial, tone: "accent" as const };
  })();

  return (
    <main className="pb-16">
      <DashboardHeader
        title={b.title}
        eyebrow={b.eyebrow}
        isAdmin={isAdmin}
        strings={d.header}
        profileHref={`${prefix}/dashboard/profile`}
        back={{ href: isCouple ? `${prefix}/dashboard/couple` : `${prefix}/dashboard`, label: b.backToDashboard }}
      />

      <section className="shell grid gap-[var(--space-xl)]">
        {searchParams?.success === "1" && (
          <div role="status" className="notice notice-success">{b.paymentReceived}</div>
        )}
        {checkoutFailed && (
          <div role="alert" className="notice notice-error">{b.checkoutFailed}</div>
        )}
        {searchParams?.manage === "unavailable" && (
          <div role="alert" className="notice notice-info">{b.manageUnavailable}</div>
        )}
        {isPastDue && (
          <div role="alert" className="notice notice-warning">{b.pastDueBody}</div>
        )}

        {/* Current status */}
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-rule pb-[var(--space-lg)]">
          <div>
            <p className="text-sm text-ink-2">{b.currentPlan}</p>
            <p className="mt-1 font-display text-[2rem] font-semibold leading-none text-ink">{isAdmin ? b.planLabelAdmin : planLabel}</p>
          </div>
          <span className={`chip font-semibold ${status.tone === "moss" ? "chip-moss" : status.tone === "red" ? "chip-error" : "chip-accent"}`}>
            {status.label}
          </span>
          {canManage && (
            <div className="w-full">
              {subscriptionNote ? <p className="text-sm text-ink-2">{subscriptionNote}</p> : null}
              {/* Cancel and resume happen here; only a failed card still needs Whop's page. */}
              <SubscriptionActions
                canceling={Boolean(membership?.cancelAtPeriodEnd)}
                strings={{
                  cancel: b.cancelSubscription,
                  cancelTitle: b.cancelTitle,
                  cancelBody: periodEnd ? t(b.cancelBody, { date: periodEnd }) : b.cancelBodyNoDate,
                  cancelConfirm: b.cancelConfirm,
                  keep: b.cancelKeep,
                  resume: b.resumeSubscription,
                  canceled: b.cancelDone,
                  resumed: b.resumeDone,
                  failed: b.cancelFailed,
                  working: b.cancelWorking,
                }}
              />
              {isPastDue ? (
                <>
                  {/* A route handler that redirects off-site: a full page load, not a client navigation. */}
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                  <a href="/api/billing/manage" className="link mt-2 inline-flex text-sm">
                    {b.updateCard}
                  </a>
                </>
              ) : null}
            </div>
          )}
          {trial?.status === "active" && !isActiveSub && !isAdmin && (
            <div className="w-full">
              <p className="text-sm text-ink-2">
                {t(b.trialPhotosUsed, { used: String(trial.photosUsed), limit: String(trial.photosLimit) })}
              </p>
              <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-paper-3">
                <div
                  className="h-full origin-left rounded-full bg-accent"
                  style={{ transform: `scaleX(${Math.min(trial.photosUsed / trial.photosLimit, 1)})` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Plan chooser */}
        {!isAdmin && !isCouple && (
          <BillingPlans
            currentPlan={currentPlan}
            currentCycle={currentCycle}
            isActiveSub={isActiveSub}
            isPastDue={isPastDue}
            locale={locale}
            paymentsEnabled={hasPayments}
            pricing={planPricing}
            currency={planCurrency}
            strings={d.billingPlans}
            checkoutStrings={{ title: b.checkoutTitle, close: b.checkoutClose }}
            buyerEmail={user.email ?? undefined}
          />
        )}
        {!isAdmin && isCouple && (
          <section>
            <h2 className="app-section-title text-ink">{b.upgradeYourPlan}</h2>
            <div className="card mt-[var(--space-md)] max-w-xl p-[var(--space-lg)]">
              <p className="font-semibold text-ink">{b.oneEvent}</p>
              <p className="mt-2 flex items-baseline gap-1.5">
                {offer?.ok ? <s className="num text-lg text-muted">{formatBam(OFFER_FULL_PRICE_BAM)}</s> : null}
                <span className="num font-display text-[2.25rem] font-semibold leading-none text-ink">{oneEventPrice}</span>
                <span className="text-sm text-muted">{b.oneTime}</span>
              </p>
              <ul className="mt-[var(--space-md)] space-y-2">
                {b.oneEventFeatures.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-ink-2">
                    <CheckIcon />
                    {f}
                  </li>
                ))}
              </ul>
              <CoupleCheckoutButton
                provider={oneEventProvider}
                productKey={env.payhipProductOneEvent ?? ""}
                userEmail={user.email ?? ""}
                paymentsEnabled={
                  oneEventProvider === "whop"
                    ? true
                    : hasPayments && Boolean(env.payhipProductOneEvent)
                }
                priceLabel={oneEventPrice}
                strings={b}
              />
              {oneEventProvider === "whop" ? (
                <OfferCodeBox
                  locale={locale}
                  strings={leadStrings}
                  applied={offerApplied}
                  storedError={offer && !offer.ok ? offer.reason : null}
                />
              ) : null}
            </div>
          </section>
        )}
      </section>
    </main>
  );
}
