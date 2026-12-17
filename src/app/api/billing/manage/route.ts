import { NextResponse } from "next/server";

import { getWhopMembership } from "@/lib/billing";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Send the signed-in subscriber to Whop's own billing page for their
 * membership (`manage_url`): update the card, cancel, see invoices. The URL
 * is read fresh from Whop each time, so it is never stored or guessed.
 *
 * When Whop gives none (no member record yet, or the key lacks the scope),
 * the billing page gets `?manage=unavailable` and shows the support address.
 */
export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const fallback = NextResponse.redirect(`${origin}/dashboard/billing?manage=unavailable`, 303);

  const supabase = await createSupabaseServerClient();
  if (!supabase) return fallback;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`, 303);

  const admin = createSupabaseAdminClient();
  if (!admin) return fallback;
  const { data: profile } = await admin
    .from("users")
    .select("subscription_provider, subscription_external_id")
    .eq("id", user.id)
    .maybeSingle();
  const membershipId = profile?.subscription_external_id;
  if (profile?.subscription_provider !== "whop" || !membershipId?.startsWith("mem_")) return fallback;

  try {
    const membership = await getWhopMembership(membershipId);
    if (membership.manageUrl?.startsWith("https://")) {
      return NextResponse.redirect(membership.manageUrl, 303);
    }
  } catch (error) {
    console.error("[billing-manage] failed", {
      userId: user.id,
      message: error instanceof Error ? error.message.slice(0, 300) : String(error),
    });
  }
  return fallback;
}
