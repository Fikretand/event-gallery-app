import { NextResponse } from "next/server";

import { setWhopCancelAtPeriodEnd, whopErrorCode } from "@/lib/billing";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Cancel the signed-in photographer's subscription at the end of the paid
 * period, or resume it (`{ resume: true }`), on confetti.ba itself: no trip to
 * Whop's billing page, which asks for a separate Whop login.
 */
export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ code: "UNAVAILABLE" }, { status: 503 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ code: "UNAUTHORIZED" }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { resume?: unknown };
  const resume = body.resume === true;

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ code: "UNAVAILABLE" }, { status: 503 });
  const { data: profile } = await admin
    .from("users")
    .select("account_type, subscription_provider, subscription_external_id")
    .eq("id", user.id)
    .maybeSingle();
  const membershipId = profile?.subscription_external_id;
  if (profile?.account_type !== "photographer" || profile.subscription_provider !== "whop" || !membershipId?.startsWith("mem_")) {
    return NextResponse.json({ code: "NO_WHOP_SUBSCRIPTION" }, { status: 409 });
  }

  try {
    await setWhopCancelAtPeriodEnd(membershipId, !resume);
    return NextResponse.json({ status: resume ? "resumed" : "canceling" });
  } catch (error) {
    console.error("[billing-cancel] failed", {
      userId: user.id,
      resume,
      message: error instanceof Error ? error.message.slice(0, 400) : String(error),
    });
    return NextResponse.json({ code: "CANCEL_FAILED", whopCode: whopErrorCode(error) }, { status: 502 });
  }
}
