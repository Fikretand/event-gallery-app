import { createHmac, timingSafeEqual } from "node:crypto";

import { env, hasPayments, hasWhop } from "@/lib/env";
import type { CheckoutPlanId, PlanId } from "@/lib/pricing";
import type { BillingCycle, UserRecord } from "@/lib/types";

export { hasPayments, hasWhop };

export type { PlanId, CheckoutPlanId } from "@/lib/pricing";
export {
  ONE_EVENT_PRICE,
  PLAN_PRICING,
  PLAN_PRICING_BAM,
  annualSavingPercent,
  formatBam,
  planPricingFor,
  yearlyTotalBam,
} from "@/lib/pricing";

// ── Payhip (active provider) ─────────────────────────────────────────────────

/**
 * Build a Payhip hosted checkout URL for a given product key.
 * Passing `email` pre-fills the buyer's email on the Payhip checkout page.
 */
export function payhipCheckoutUrl(productKey: string, email: string): string {
  return `https://payhip.com/b/${productKey}?email=${encodeURIComponent(email)}`;
}

/** Product key for a given photographer plan + billing cycle, or undefined if not yet configured. */
export function getPayhipProductKey(plan: PlanId, cycle: BillingCycle): string | undefined {
  const map: Record<PlanId, Record<BillingCycle, string | undefined>> = {
    solo: { monthly: env.payhipProductSoloMonthly, yearly: env.payhipProductSoloYearly },
    pro: { monthly: env.payhipProductProMonthly, yearly: env.payhipProductProYearly },
  };
  return map[plan][cycle];
}

/** Reverse lookup: which plan + cycle does a Payhip product key belong to? */
export function planFromPayhipProduct(productKey: string): {
  plan: CheckoutPlanId;
  cycle: BillingCycle | "one_time";
} | null {
  if (!productKey) return null;
  if (productKey === env.payhipProductOneEvent) return { plan: "couple", cycle: "one_time" };
  if (productKey === env.payhipProductSoloMonthly) return { plan: "solo", cycle: "monthly" };
  if (productKey === env.payhipProductSoloYearly) return { plan: "solo", cycle: "yearly" };
  if (productKey === env.payhipProductProMonthly) return { plan: "pro", cycle: "monthly" };
  if (productKey === env.payhipProductProYearly) return { plan: "pro", cycle: "yearly" };
  return null;
}

/**
 * Whether a purchased plan is one this kind of account can hold. One Event is
 * the couple product and Solo/Pro are the photographer subscriptions; a
 * mismatch (a photographer buying One Event, or an unknown product) must not
 * touch the account, or a 79 KM one-time order would grant a permanent paid
 * photographer plan. Applies to every status, a refund included: refunding the
 * stray order must not cancel the subscription the account really has.
 */
export function planFitsAccount(plan: CheckoutPlanId | null | undefined, accountType: string | null | undefined) {
  if (!plan) return false;
  return accountType === "couple" ? plan === "couple" : plan === "solo" || plan === "pro";
}

/**
 * Whether a billing event should change the account, given what was applied
 * before. Webhooks can arrive late, twice, or out of order:
 *
 * - "stale": older than the last event applied (a retried `order.paid` landing
 *   after the `subscription.revoked` that followed it must not re-activate).
 * - "other_entitlement": a downgrade (refund, cancel, past due) for a purchase
 *   that is not the one the account holds now — refunding an old order must
 *   not cancel the subscription bought since.
 */
export function billingEventDecision(input: {
  eventAt: Date | null;
  lastAppliedAt: string | null | undefined;
  status: string | null;
  externalId: string | null;
  currentExternalId: string | null | undefined;
}): "apply" | "stale" | "other_entitlement" {
  if (input.eventAt && input.lastAppliedAt && input.eventAt.getTime() < new Date(input.lastAppliedAt).getTime()) {
    return "stale";
  }
  const downgrade = input.status !== "active" && input.status !== "trialing";
  if (downgrade && input.currentExternalId && input.externalId !== input.currentExternalId) {
    return "other_entitlement";
  }
  return "apply";
}

// ── Whop (active provider) ───────────────────────────────────────────────────

/**
 * Payload shape the webhook and the REST reads are pinned to. Whop versions
 * `data` by date; pinning keeps a field rename on their side from silently
 * breaking activation here. The webhook endpoint is created with the same pin.
 */
export const WHOP_API_VERSION_DATE = "2026-08-14";

function whopApiBase(): string {
  return env.whopEnvironment === "sandbox"
    ? "https://sandbox-api.whop.com/api/v1"
    : "https://api.whop.com/api/v1";
}

/** Authenticated call to the Whop REST API. Throws with Whop's own error body. */
export async function whopRequest<T>(
  path: string,
  init: { method?: "GET" | "POST" | "PATCH"; body?: unknown } = {},
): Promise<T> {
  if (!env.whopApiKey) throw new Error("PAYMENTS_NOT_CONFIGURED");
  const res = await fetch(`${whopApiBase()}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${env.whopApiKey}`,
      "Api-Version-Date": WHOP_API_VERSION_DATE,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Whop ${init.method ?? "GET"} ${path} failed (${res.status}): ${await res.text()}`);
  }
  return (await res.json()) as T;
}

/** Whop plan (`plan_…`) for a plan + cycle, or undefined when not configured. */
export function getWhopPlanId(plan: CheckoutPlanId, cycle: BillingCycle): string | undefined {
  if (plan === "couple") return env.whopPlanOneEvent;
  const map: Record<PlanId, Record<BillingCycle, string | undefined>> = {
    solo: { monthly: env.whopPlanSoloMonthly, yearly: env.whopPlanSoloYearly },
    pro: { monthly: env.whopPlanProMonthly, yearly: env.whopPlanProYearly },
  };
  return map[plan][cycle];
}

/** Reverse lookup: which plan + cycle does a Whop plan id belong to? */
export function planFromWhopPlan(planId: string | null | undefined): {
  plan: CheckoutPlanId;
  cycle: BillingCycle | "one_time";
} | null {
  if (!planId) return null;
  if (planId === env.whopPlanOneEvent) return { plan: "couple", cycle: "one_time" };
  // One Event bought with a lead's discount code (src/lib/leads.ts).
  if (planId === env.whopPlanOneEventOffer || planId === env.whopPlanOneEventOfferFinal) {
    return { plan: "couple", cycle: "one_time" };
  }
  if (planId === env.whopPlanSoloMonthly) return { plan: "solo", cycle: "monthly" };
  if (planId === env.whopPlanSoloYearly) return { plan: "solo", cycle: "yearly" };
  if (planId === env.whopPlanProMonthly) return { plan: "pro", cycle: "monthly" };
  if (planId === env.whopPlanProYearly) return { plan: "pro", cycle: "yearly" };
  return null;
}

/**
 * Create a Whop checkout configuration; return its id and hosted URL.
 *
 * The buyer's account id travels in `metadata.userId`. Whop copies checkout
 * metadata onto the payment and the membership it creates, so every webhook
 * for this purchase — first payment, renewals, cancellation — names the exact
 * account that started it, whatever email the buyer pays with.
 *
 * The id is what the embedded Checkout element mounts from, so the metadata
 * is set here on the server and never by the page; the URL is the hosted page
 * the browser falls back to when the element cannot load.
 */
export async function createWhopCheckout(opts: {
  planId: string;
  user: { id: string };
  redirectUrl: string;
  /** A lead's discount code; the webhook marks it used once the payment lands. */
  leadCode?: string;
}): Promise<{ id: string; url: string }> {
  const checkout = await whopRequest<{ id?: string; purchase_url?: string | null }>("/checkout_configurations", {
    method: "POST",
    body: {
      ...(env.whopAccountId ? { account_id: env.whopAccountId } : {}),
      variant_id: opts.planId,
      metadata: { userId: opts.user.id, ...(opts.leadCode ? { leadCode: opts.leadCode } : {}) },
      redirect_url: opts.redirectUrl,
    },
  });
  if (!checkout.id || !checkout.purchase_url) throw new Error("Checkout id or URL missing in Whop response.");
  return { id: checkout.id, url: checkout.purchase_url };
}

/** The Whop product stand orders are charged under; found by title, made once if missing. */
const WHOP_SHOP_PRODUCT_TITLE = "Confetti – kartica na stalku";
let whopShopProductId: Promise<string> | null = null;

async function ensureWhopShopProduct(): Promise<string> {
  if (!env.whopAccountId) throw new Error("WHOP_ACCOUNT_ID is not set.");
  const accountId = env.whopAccountId;
  const products = await whopRequest<{ data?: { id: string; title?: string }[] }>(
    `/products?account_id=${encodeURIComponent(accountId)}&first=100`,
  );
  const found = products.data?.find((product) => product.title === WHOP_SHOP_PRODUCT_TITLE);
  if (found) return found.id;
  const created = await whopRequest<{ id?: string }>("/products", {
    method: "POST",
    body: {
      account_id: accountId,
      title: WHOP_SHOP_PRODUCT_TITLE,
      description: "Vaša QR kartica odštampana i postavljena u stalak, s dostavom. Narudžba iz Confetti dashboarda.",
      send_welcome_message: false,
    },
  });
  if (!created.id) throw new Error("Whop did not return the stands product id.");
  return created.id;
}

/**
 * A Whop checkout for one stand order, for exactly its total (pieces plus
 * delivery): an inline one-time hidden variant under the stands product. The
 * order id rides in metadata; the webhook marks the order paid from it. No
 * `userId` in the metadata, so the subscription code never treats it as a
 * plan purchase.
 */
export async function createWhopShopCheckout(opts: {
  orderId: string;
  amountKm: number;
  title: string;
  redirectUrl: string;
}): Promise<{ id: string; url: string }> {
  if (!env.whopAccountId) throw new Error("WHOP_ACCOUNT_ID is not set.");
  whopShopProductId ??= ensureWhopShopProduct().catch((error) => {
    whopShopProductId = null;
    throw error;
  });
  const productId = await whopShopProductId;
  const checkout = await whopRequest<{ id?: string; purchase_url?: string | null }>("/checkout_configurations", {
    method: "POST",
    body: {
      account_id: env.whopAccountId,
      variant: {
        account_id: env.whopAccountId,
        product_id: productId,
        billing_type: "one_time",
        currency: "bam",
        initial_price: opts.amountKm,
        // Whop refuses a plan title over 30 characters.
        title: opts.title.slice(0, 30),
        visibility: "hidden",
        release_method: "buy_now",
        override_tax_type: "inclusive",
      },
      metadata: { shopOrderId: opts.orderId },
      redirect_url: opts.redirectUrl,
    },
  });
  if (!checkout.id || !checkout.purchase_url) throw new Error("Checkout id or URL missing in Whop response.");
  return { id: checkout.id, url: checkout.purchase_url };
}

/**
 * Verify a Whop webhook delivery (Standard Webhooks).
 *
 * Whop signs `${webhook-id}.${webhook-timestamp}.${body}` with HMAC-SHA256,
 * keyed on the literal UTF-8 bytes of the `ws_…` secret, prefix included —
 * unlike Polar, nothing is stripped or base64-decoded (this is what
 * `unwrapWebhook` in `@whop/sdk` does too). The header is a space-separated
 * list of `v1,<base64 mac>`.
 */
export function verifyWhopSignature(input: {
  secret: string;
  id: string;
  timestamp: string;
  body: string;
  signatureHeader: string;
}): boolean {
  const expected = Buffer.from(
    createHmac("sha256", Buffer.from(input.secret, "utf8"))
      .update(`${input.id}.${input.timestamp}.${input.body}`)
      .digest("base64"),
    "utf8",
  );
  return input.signatureHeader
    .split(" ")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => (part.includes(",") ? part.slice(part.indexOf(",") + 1) : part))
    .some((candidate) => {
      const provided = Buffer.from(candidate, "utf8");
      return provided.length === expected.length && timingSafeEqual(provided, expected);
    });
}

/**
 * Map a Whop membership status onto ours. `active`/`trialing` grant access and
 * `past_due` is Whop's grace period; everything else (`canceled`, `expired`,
 * `completed`, `unresolved`) means the subscription has ended.
 */
export function whopMembershipStatus(status: string | null | undefined): "active" | "trialing" | "past_due" | "canceled" {
  if (status === "active" || status === "trialing" || status === "past_due") return status;
  return "canceled";
}

// ── LemonSqueezy (dormant — kept for future re-activation) ───────────────────

/** LemonSqueezy variant id for a given plan + cycle (undefined until configured). */
export function getVariantId(plan: PlanId, cycle: BillingCycle): string | undefined {
  const map: Record<PlanId, Record<BillingCycle, string | undefined>> = {
    solo: { monthly: env.lsVariantSoloMonthly, yearly: env.lsVariantSoloYearly },
    pro: { monthly: env.lsVariantProMonthly, yearly: env.lsVariantProYearly },
  };
  return map[plan][cycle];
}

/** Reverse lookup: which plan does a LemonSqueezy variant id belong to? */
export function planFromVariant(variantId: string): PlanId | null {
  const v = String(variantId);
  if (v === env.lsVariantSoloMonthly || v === env.lsVariantSoloYearly) return "solo";
  if (v === env.lsVariantProMonthly || v === env.lsVariantProYearly) return "pro";
  return null;
}

// ── Shared helpers ────────────────────────────────────────────────────────────

/** Is the user a paying subscriber (active or in provider-managed trial), not just our free trial? */
export function hasActiveSubscription(
  user: Pick<UserRecord, "subscription_status">,
): boolean {
  return user.subscription_status === "active" || user.subscription_status === "trialing";
}

/**
 * Whether the account still has its paid features. `past_due` is Whop's grace
 * period while it retries a failed card: the photographer keeps everything
 * (guests at a wedding that day must not be turned away over a card retry),
 * and the dashboard asks them to fix the payment instead.
 */
export function hasPaidAccess(status: string | null | undefined): boolean {
  return status === "active" || status === "trialing" || status === "past_due";
}

// ── Switching plans on a running subscription ────────────────────────────────

export type PlanChoice = { plan: PlanId; cycle: BillingCycle };

/**
 * What choosing `target` means for someone already on `current`.
 *
 * - "same": nothing to do.
 * - "upgrade": Solo → Pro on the same cycle; charged now for the rest of the
 *   period (Whop `change_variant`, `charge_now`).
 * - "downgrade": Pro → Solo on the same cycle; takes effect at the renewal
 *   (Whop `scheduled_variant_id`), so nobody loses what they paid for.
 * - "cycle_change": monthly ↔ yearly. Whop changes a membership's plan only
 *   within one billing period, so this cannot be done on the running
 *   subscription. Buying a second one would bill both, which is exactly the
 *   double charge this replaces, so it is refused and goes through support.
 */
export function planSwitchKind(current: PlanChoice, target: PlanChoice): "same" | "upgrade" | "downgrade" | "cycle_change" {
  if (current.cycle !== target.cycle) return "cycle_change";
  if (current.plan === target.plan) return "same";
  return target.plan === "pro" ? "upgrade" : "downgrade";
}

export type WhopMembershipInfo = {
  id: string;
  status: string | null;
  planId: string | null;
  manageUrl: string | null;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  scheduledPlanId: string | null;
};

/** Read one membership back from Whop (REST shapes: nested `plan.id`). */
export async function getWhopMembership(membershipId: string): Promise<WhopMembershipInfo> {
  const m = await whopRequest<{
    id: string;
    status?: string | null;
    plan?: { id?: string | null } | null;
    plan_id?: string | null;
    variant_id?: string | null;
    manage_url?: string | null;
    cancel_at_period_end?: boolean | null;
    current_period_end?: string | null;
    scheduled_variant_id?: string | null;
  }>(`/memberships/${encodeURIComponent(membershipId)}`);
  return {
    id: m.id,
    status: m.status ?? null,
    planId: m.variant_id ?? m.plan_id ?? m.plan?.id ?? null,
    manageUrl: m.manage_url ?? null,
    cancelAtPeriodEnd: Boolean(m.cancel_at_period_end),
    currentPeriodEnd: m.current_period_end ?? null,
    scheduledPlanId: m.scheduled_variant_id ?? null,
  };
}

/** Upgrade a running membership now, charging the difference for the rest of the period. */
export async function upgradeWhopMembership(membershipId: string, planId: string) {
  return whopRequest<{ id: string; latest_variant_change?: { status?: string | null } | null }>(
    `/memberships/${encodeURIComponent(membershipId)}/change_variant`,
    { method: "POST", body: { variant_id: planId, proration_behavior: "charge_now" } },
  );
}

/** Move a running membership to another plan at its next renewal (or clear that with `null`). */
export async function scheduleWhopMembershipPlan(membershipId: string, planId: string | null) {
  return whopRequest<{ id: string }>(`/memberships/${encodeURIComponent(membershipId)}`, {
    method: "PATCH",
    body: { scheduled_variant_id: planId },
  });
}

/**
 * Cancel at the end of the paid period (`true`), or take that back (`false`).
 * The member keeps everything until the period ends; the wind-down in
 * plan-rules.ts starts from there.
 */
export async function setWhopCancelAtPeriodEnd(membershipId: string, cancel: boolean) {
  return whopRequest<{ id: string }>(`/memberships/${encodeURIComponent(membershipId)}`, {
    method: "PATCH",
    body: { cancel_at_period_end: cancel },
  });
}

/** Whop's machine-readable refusal code from a whopRequest error, if any. */
export function whopErrorCode(error: unknown): string | null {
  const message = error instanceof Error ? error.message : String(error);
  const match = message.match(/"code"\s*:\s*"([a-z0-9_]+)"/i);
  return match ? match[1] : null;
}

/**
 * Create a LemonSqueezy hosted checkout and return its URL.
 * Throws "PAYMENTS_NOT_CONFIGURED" / "PLAN_VARIANT_NOT_CONFIGURED" when dormant.
 */
export async function createCheckout(opts: {
  plan: PlanId;
  cycle: BillingCycle;
  user: { id: string; email: string };
  redirectUrl: string;
}): Promise<string> {
  if (!hasPayments) throw new Error("PAYMENTS_NOT_CONFIGURED");

  const variantId = getVariantId(opts.plan, opts.cycle);
  if (!variantId) throw new Error("PLAN_VARIANT_NOT_CONFIGURED");

  const res = await fetch("https://api.lemonsqueezy.com/v1/checkouts", {
    method: "POST",
    headers: {
      Accept: "application/vnd.api+json",
      "Content-Type": "application/vnd.api+json",
      Authorization: `Bearer ${env.lemonSqueezyApiKey}`,
    },
    body: JSON.stringify({
      data: {
        type: "checkouts",
        attributes: {
          checkout_data: {
            email: opts.user.email,
            custom: { user_id: opts.user.id, plan: opts.plan },
          },
          product_options: { redirect_url: opts.redirectUrl },
        },
        relationships: {
          store: { data: { type: "stores", id: String(env.lemonSqueezyStoreId) } },
          variant: { data: { type: "variants", id: String(variantId) } },
        },
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Checkout failed (${res.status}): ${await res.text()}`);
  }

  const json = await res.json();
  const url = json?.data?.attributes?.url as string | undefined;
  if (!url) throw new Error("Checkout URL missing in LemonSqueezy response.");
  return url;
}
