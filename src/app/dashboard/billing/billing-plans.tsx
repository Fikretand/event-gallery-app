"use client";

import { useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { track } from "@/lib/analytics";
import { t, type Dict } from "@/lib/i18n/index";
import { CheckIcon } from "@/components/ui/check-icon";
import {
  WhopCheckoutDialog,
  type CheckoutDialogStrings,
  type WhopCheckoutSession,
} from "@/components/whop-checkout-dialog";

type PlanId = "solo" | "pro";
type Cycle = "monthly" | "yearly";

const PLAN_META: Record<PlanId, { name: string; accent: boolean }> = {
  solo: { name: "Solo", accent: false },
  pro: { name: "Pro", accent: true },
};

export function BillingPlans({
  currentPlan,
  currentCycle,
  isActiveSub,
  isPastDue,
  locale,
  paymentsEnabled,
  pricing,
  currency,
  strings,
  checkoutStrings,
  buyerEmail,
}: {
  currentPlan: PlanId;
  /** The running subscription's cycle, when Whop told us; null otherwise. */
  currentCycle: Cycle | null;
  isActiveSub: boolean;
  isPastDue: boolean;
  locale: "en" | "bs";
  paymentsEnabled: boolean;
  pricing: Record<PlanId, Record<Cycle, number>>;
  /** Whop bills in BAM; the legacy providers bill in EUR. */
  currency: "BAM" | "EUR";
  strings: Dict["dashboard"]["billingPlans"];
  checkoutStrings: CheckoutDialogStrings;
  /** Prefills the email field of the embedded checkout. */
  buyerEmail?: string;
}) {
  const s = strings;
  const features: Record<PlanId, string[]> = { solo: s.soloFeatures, pro: s.proFeatures };
  const router = useRouter();
  const [cycle, setCycle] = useState<Cycle>(currentCycle ?? "yearly");
  const [confirmPlan, setConfirmPlan] = useState<PlanId | null>(null);
  const [noticeTone, setNoticeTone] = useState<"info" | "success">("info");
  const [pending, startTransition] = useTransition();
  const [busyPlan, setBusyPlan] = useState<PlanId | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [session, setSession] = useState<WhopCheckoutSession | null>(null);

  const planName = (plan: PlanId) => PLAN_META[plan].name;

  /** A subscriber changes the membership they have; nobody buys a second one. */
  function switchPlan(plan: PlanId) {
    setConfirmPlan(null);
    setNotice(null);
    setBusyPlan(plan);
    track("switch_plan", { plan, cycle });
    startTransition(async () => {
      try {
        const res = await fetch("/api/billing/change-plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan, cycle }),
        });
        const json = await res.json().catch(() => ({}));
        const name = planName(plan);
        if (res.ok) {
          setNoticeTone("success");
          if (json.status === "changed") setNotice(t(s.switchChanged, { name }));
          else if (json.status === "pending") setNotice(s.switchPending);
          else if (json.status === "scheduled")
            setNotice(
              json.at
                ? t(s.switchScheduled, { name, date: new Date(json.at).toLocaleDateString(locale === "bs" ? "bs-BA" : "en-GB") })
                : t(s.switchScheduledNoDate, { name }),
            );
          else setNotice(t(s.switchUnchanged, { name }));
          router.refresh();
          return;
        }
        setNoticeTone("info");
        setNotice(
          json.error === "CYCLE_CHANGE"
            ? s.cycleChange
            : json.error === "PAST_DUE"
              ? s.pastDueSwitch
              : s.switchFailed,
        );
      } catch {
        setNoticeTone("info");
        setNotice(s.networkError);
      } finally {
        setBusyPlan(null);
      }
    });
  }

  function choose(plan: PlanId) {
    if (isActiveSub) {
      if (currentCycle && cycle !== currentCycle) {
        setNoticeTone("info");
        setNotice(s.cycleChange);
        return;
      }
      if (isPastDue) {
        setNoticeTone("info");
        setNotice(s.pastDueSwitch);
        return;
      }
      setConfirmPlan(plan);
      return;
    }
    setNotice(null);
    setNoticeTone("info");
    setBusyPlan(plan);
    track("begin_checkout", { plan, cycle });
    startTransition(async () => {
      try {
        const res = await fetch("/api/billing/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan, cycle }),
        });
        if (res.ok) {
          const json = await res.json();
          // Whop: pay in a dialog on this page. Other providers: their own page.
          if (json.checkoutConfiguration && json.url) {
            setSession(json as WhopCheckoutSession);
            return;
          }
          if (json.url) {
            window.location.href = json.url;
            return;
          }
        }
        if (res.status === 503) {
          setNotice(s.paymentsNote);
        } else if (res.status === 409) {
          setNotice(s.alreadySubscribed);
        } else {
          const { error } = await res.json().catch(() => ({ error: s.genericError }));
          setNotice(error ?? s.genericError);
        }
      } catch {
        setNotice(s.networkError);
      } finally {
        setBusyPlan(null);
      }
    });
  }

  const plans: PlanId[] = ["solo", "pro"];

  return (
    <div className="space-y-[var(--space-lg)]">
      {/* Billing cycle toggle */}
      <div role="group" aria-label={`${s.yearly} / ${s.monthly}`} className="inline-flex rounded-full bg-paper-2 p-1 text-sm">
        {(["yearly", "monthly"] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={cycle === c}
            onClick={() => setCycle(c)}
            className={`inline-flex min-h-10 items-center whitespace-nowrap rounded-full px-4 font-semibold transition-colors duration-[var(--dur-micro)] ${
              cycle === c ? "bg-card text-ink shadow-[var(--shadow-card)]" : "text-ink-2 hover:text-ink"
            }`}
          >
            {c === "yearly" ? s.yearly : s.monthly}
          </button>
        ))}
      </div>

      {notice && (
        <div role="status" className={`notice ${noticeTone === "success" ? "notice-success" : "notice-info"}`}>
          {notice}
        </div>
      )}

      {/* The two plans as columns of one table, parted by a hairline. */}
      <div className="grid border-t border-rule md:grid-cols-2 md:divide-x md:divide-rule">
        {plans.map((plan) => {
          const meta = PLAN_META[plan];
          const planFeatures = features[plan];
          const price = pricing[plan][cycle];
          // The current plan is the one on the cycle it bills on; the same plan
          // on the other cycle is a change that goes through support.
          const isCurrent = isActiveSub && currentPlan === plan && (!currentCycle || currentCycle === cycle);
          const isBusy = pending && busyPlan === plan;

          return (
            <div key={plan} className="flex flex-col border-b border-rule py-[var(--space-lg)] md:border-b-0 md:px-[var(--space-lg)] md:first:pl-0">
              <p className="flex items-center gap-3">
                <span className="app-section-title text-ink">{meta.name}</span>
                {meta.accent ? <span className="chip chip-accent">{s.mostPopular}</span> : null}
              </p>
              <p className="mt-3 flex items-baseline gap-1.5">
                <span className="num font-display text-[2.25rem] font-semibold leading-none text-ink">
                  {currency === "BAM" ? `${price} KM` : `\u20AC${price}`}
                </span>
                <span className="text-sm text-muted">{s.perMonth}</span>
              </p>
              <p className="meta mt-1">{cycle === "yearly" ? s.billedYearly : s.billedMonthly}</p>

              <ul className="mt-[var(--space-md)] flex-1 space-y-2">
                {planFeatures.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-ink-2">
                    <CheckIcon />
                    {f}
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => choose(plan)}
                disabled={isCurrent || isBusy}
                aria-busy={isBusy}
                className={`btn mt-[var(--space-lg)] w-full ${isCurrent ? "btn-secondary" : meta.accent ? "btn-primary" : "btn-secondary"}`}
              >
                {isCurrent
                  ? s.currentPlan
                  : isBusy
                    ? s.starting
                    : isActiveSub
                      ? t(s.switchTo, { name: meta.name })
                      : t(s.get, { name: meta.name })}
              </button>
            </div>
          );
        })}
      </div>

      {!paymentsEnabled && <p className="meta">{s.paymentsUnavailable}</p>}

      <ConfirmDialog
        open={confirmPlan !== null}
        title={
          confirmPlan
            ? t(confirmPlan === "pro" ? s.switchUpgradeTitle : s.switchDowngradeTitle, { name: planName(confirmPlan) })
            : ""
        }
        body={
          confirmPlan
            ? t(confirmPlan === "pro" ? s.switchUpgradeBody : s.switchDowngradeBody, { name: planName(confirmPlan) })
            : ""
        }
        confirmLabel={s.switchConfirm}
        cancelLabel={s.switchCancel}
        onConfirm={() => confirmPlan && switchPlan(confirmPlan)}
        onCancel={() => setConfirmPlan(null)}
      />

      {session && (
        <WhopCheckoutDialog
          session={session}
          buyerEmail={buyerEmail}
          strings={checkoutStrings}
          onClose={() => setSession(null)}
        />
      )}
    </div>
  );
}
