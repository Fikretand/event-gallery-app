import { NextResponse } from "next/server";

import {
  createCheckout,
  createWhopCheckout,
  getPayhipProductKey,
  getWhopPlanId,
  hasPaidAccess,
  hasPayments,
  hasWhop,
  payhipCheckoutUrl,
  planFitsAccount,
  type CheckoutPlanId,
  type PlanId,
} from "@/lib/billing";
import { getAccountTypeForUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { recordOfferCheckoutError } from "@/lib/leads";
import { currentOffer } from "@/lib/offer-current";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { BillingCycle } from "@/lib/types";

export async function POST(request: Request) {
  // Set once a lead's code is in play, so a failure can be kept on the lead.
  let leadCode: string | undefined;
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase is not configured." }, { status: 500 });
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    if (!hasPayments) {
      return NextResponse.json({ error: "PAYMENTS_NOT_CONFIGURED" }, { status: 503 });
    }

    const body = await request.json().catch(() => ({}));
    const plan = body.plan as CheckoutPlanId;
    const cycle = (body.cycle ?? "yearly") as BillingCycle;
    const email = user.email ?? "";

    // The webhooks refuse a product the account cannot hold; refusing it here
    // too keeps a photographer from paying for One Event by mistake.
    const accountType = await getAccountTypeForUser(supabase, user.id, user.user_metadata?.account_type);
    if (!planFitsAccount(plan, accountType)) {
      return NextResponse.json({ error: "PLAN_NOT_FOR_ACCOUNT" }, { status: 400 });
    }

    // A photographer who already pays must change the running subscription
    // (/api/billing/change-plan), never buy a second one: a second checkout
    // started a new membership while the old one kept billing.
    if (plan === "solo" || plan === "pro") {
      const { data: profile } = await supabase
        .from("users")
        .select("subscription_status")
        .eq("id", user.id)
        .maybeSingle();
      if (hasPaidAccess(profile?.subscription_status)) {
        return NextResponse.json({ error: "ALREADY_SUBSCRIBED" }, { status: 409 });
      }
    }

    // NEXT_PUBLIC_APP_URL wins when it is really configured. It falls back to
    // localhost, which a provider will reject as a return URL, so on a
    // deployment without it (e.g. a Vercel preview) use the request's own
    // origin instead of sending the buyer to localhost.
    const configuredBase = env.appUrl.replace(/\/$/, "");
    const requestOrigin = new URL(request.url).origin;
    const baseUrl = configuredBase.startsWith("http://localhost")
      ? requestOrigin
      : configuredBase;
    // Land on the dashboard home; couples are forwarded to theirs, flag intact.
    const successUrl = `${baseUrl}/dashboard?paid=1`;

    // ── Whop — preferred when configured ─────────────────────────────────
    // Works for every plan; the buyer's account id rides along in metadata so
    // the webhook can activate the right account regardless of payment email.
    // The page embeds the checkout from `checkoutConfiguration` and keeps
    // `url` (the hosted page) as its fallback.
    if (hasWhop) {
      let whopPlanId = getWhopPlanId(plan, cycle);
      // A lead's discount code (remembered in a cookie) swaps in the offer
      // plan. currentOffer is what the billing page showed, so the price on
      // the button is the price Whop charges; a code that has gone bad since
      // falls back to the regular price, and the page will say why on reload.
      if (plan === "couple") {
        const offer = await currentOffer(user.email);
        if (offer?.ok) {
          whopPlanId = offer.planId;
          leadCode = offer.lead.code;
        }
      }
      if (whopPlanId) {
        const checkout = await createWhopCheckout({
          planId: whopPlanId,
          user: { id: user.id },
          redirectUrl: successUrl,
          leadCode,
        });
        return NextResponse.json({
          url: checkout.url,
          checkoutConfiguration: checkout.id,
          environment: env.whopEnvironment,
        });
      }
      // No Whop plan for this one yet — fall through to the legacy paths.
    }

    // ── Couple: one-time Payhip purchase ─────────────────────────────────
    if (plan === "couple") {
      const productKey = env.payhipProductOneEvent;
      if (!productKey) {
        return NextResponse.json({ error: "PLAN_VARIANT_NOT_CONFIGURED" }, { status: 503 });
      }
      return NextResponse.json({ url: payhipCheckoutUrl(productKey, email) });
    }

    // ── Photographer plans ────────────────────────────────────────────────
    if (plan !== "solo" && plan !== "pro") {
      return NextResponse.json({ error: "Invalid plan." }, { status: 400 });
    }
    if (cycle !== "monthly" && cycle !== "yearly") {
      return NextResponse.json({ error: "Invalid billing cycle." }, { status: 400 });
    }

    // Prefer Payhip product if configured
    const payhipKey = getPayhipProductKey(plan as PlanId, cycle);
    if (payhipKey) {
      return NextResponse.json({ url: payhipCheckoutUrl(payhipKey, email) });
    }

    // Fallback: LemonSqueezy (dormant until configured)
    const url = await createCheckout({
      plan: plan as PlanId,
      cycle,
      user: { id: user.id, email },
      redirectUrl: successUrl,
    });

    return NextResponse.json({ url });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to start checkout.";
    // The provider's own error (wrong environment, unknown product, bad return
    // URL) is the only thing that explains a failed checkout, and the browser
    // never sees it — log it so it lands in the deployment logs.
    console.error("[checkout] failed", {
      message,
      whopEnvironment: env.whopEnvironment,
      detail: error instanceof Error ? (error.cause ?? error.stack?.slice(0, 500)) : error,
    });
    if (leadCode) await recordOfferCheckoutError(leadCode, message);
    const status = message.includes("NOT_CONFIGURED") ? 503 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
