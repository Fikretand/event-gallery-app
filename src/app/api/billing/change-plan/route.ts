import { NextResponse } from "next/server";

import { getAccountTypeForUser } from "@/lib/auth";
import {
  getWhopMembership,
  getWhopPlanId,
  hasPaidAccess,
  planFromWhopPlan,
  planSwitchKind,
  scheduleWhopMembershipPlan,
  upgradeWhopMembership,
} from "@/lib/billing";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { BillingCycle } from "@/lib/types";

/**
 * Change a photographer's running Whop subscription between Solo and Pro.
 *
 * Before this, "Switch to Pro" opened a new checkout: a second membership
 * started while the first kept billing, and every renewal of the old one put
 * the account back on Solo. Now the plan changes on the membership the account
 * already has:
 *
 * - upgrade: now, charging the difference for the rest of the period;
 * - downgrade: at the next renewal, so the paid-for period is kept;
 * - monthly <-> yearly: Whop cannot do it on a running membership, so the
 *   answer is CYCLE_CHANGE and the page sends the photographer to support.
 *
 * The plan the account is on is read from Whop, not from the request.
 */
export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured." }, { status: 500 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const plan = body.plan;
  const cycle = body.cycle as BillingCycle;
  if ((plan !== "solo" && plan !== "pro") || (cycle !== "monthly" && cycle !== "yearly")) {
    return NextResponse.json({ error: "INVALID_PLAN" }, { status: 400 });
  }

  const accountType = await getAccountTypeForUser(supabase, user.id, user.user_metadata?.account_type);
  if (accountType !== "photographer") return NextResponse.json({ error: "PLAN_NOT_FOR_ACCOUNT" }, { status: 400 });

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Admin client unavailable." }, { status: 500 });
  const { data: profile } = await admin
    .from("users")
    .select("subscription_status, subscription_provider, subscription_external_id")
    .eq("id", user.id)
    .maybeSingle();

  const membershipId = profile?.subscription_external_id;
  if (
    !profile ||
    !hasPaidAccess(profile.subscription_status) ||
    profile.subscription_provider !== "whop" ||
    !membershipId?.startsWith("mem_")
  ) {
    // Manually activated or a non-Whop plan: only support can change it.
    return NextResponse.json({ error: "NO_WHOP_SUBSCRIPTION" }, { status: 409 });
  }

  try {
    const membership = await getWhopMembership(membershipId);
    const current = planFromWhopPlan(membership.planId);
    if (!current || current.plan === "couple" || current.cycle === "one_time") {
      return NextResponse.json({ error: "NO_WHOP_SUBSCRIPTION" }, { status: 409 });
    }
    if (membership.status === "past_due") {
      // The card has to work before Whop will move or charge the membership.
      return NextResponse.json({ error: "PAST_DUE" }, { status: 409 });
    }

    const kind = planSwitchKind({ plan: current.plan, cycle: current.cycle }, { plan, cycle });
    if (kind === "same") {
      // Choosing the current plan again undoes a downgrade scheduled earlier.
      if (membership.scheduledPlanId) await scheduleWhopMembershipPlan(membershipId, null);
      return NextResponse.json({ status: "unchanged" });
    }
    if (kind === "cycle_change") return NextResponse.json({ error: "CYCLE_CHANGE" }, { status: 409 });

    const targetPlanId = getWhopPlanId(plan, cycle);
    if (!targetPlanId) return NextResponse.json({ error: "PLAN_VARIANT_NOT_CONFIGURED" }, { status: 503 });

    if (kind === "downgrade") {
      await scheduleWhopMembershipPlan(membershipId, targetPlanId);
      return NextResponse.json({ status: "scheduled", at: membership.currentPeriodEnd });
    }

    const changed = await upgradeWhopMembership(membershipId, targetPlanId);
    const pending = changed.latest_variant_change?.status === "pending";
    if (!pending) {
      // The webhook (membership.updated) says the same a moment later; writing
      // it now keeps the page from showing Solo right after paying for Pro.
      await admin.from("users").update({ plan_tier: plan }).eq("id", user.id);
    }
    return NextResponse.json({ status: pending ? "pending" : "changed" });
  } catch (error) {
    console.error("[change-plan] failed", {
      userId: user.id,
      plan,
      cycle,
      message: error instanceof Error ? error.message.slice(0, 500) : String(error),
    });
    return NextResponse.json({ error: "SWITCH_FAILED" }, { status: 502 });
  }
}
