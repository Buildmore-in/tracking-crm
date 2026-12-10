import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const filter = searchParams.get("filter") ?? "all";
  const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") ?? 50)));

  const supabase = createSupabaseAdminClient();
  let query = supabase
    .from("visitor_sessions")
    .select(
      "id, visitor_id, session_id, customer_id, started_at, last_activity_at, ended_at, entry_page, exit_page, current_page, current_activity, source, medium, campaign, device_type, browser, operating_system, consent_status"
    )
    .order("last_activity_at", { ascending: false })
    .limit(limit);

  if (filter === "anonymous") {
    query = query.is("customer_id", null);
  } else if (filter === "authenticated") {
    query = query.not("customer_id", "is", null);
  }

  const { data: sessions, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const visitorIds = Array.from(new Set((sessions ?? []).map((s) => s.visitor_id)));
  const sessionIds = (sessions ?? []).map((s) => s.session_id);

  const [{ data: profiles }, { data: carts }, { data: checkouts }, { data: journeys }] =
    await Promise.all([
      visitorIds.length
        ? supabase
            .from("visitor_profiles")
            .select("visitor_id, firebase_uid, customer_name, customer_email, customer_phone, total_orders, total_revenue")
            .in("visitor_id", visitorIds)
        : Promise.resolve({ data: [] }),
      sessionIds.length
        ? supabase
            .from("cart_snapshots")
            .select("session_id, cart_value, item_count, status")
            .in("session_id", sessionIds)
        : Promise.resolve({ data: [] }),
      sessionIds.length
        ? supabase
            .from("checkout_sessions")
            .select("session_id, checkout_step, checkout_status")
            .in("session_id", sessionIds)
        : Promise.resolve({ data: [] }),
      sessionIds.length
        ? supabase
            .from("customer_journeys")
            .select("session_id, journey_status, converted")
            .in("session_id", sessionIds)
        : Promise.resolve({ data: [] }),
    ]);

  const profileMap = new Map((profiles ?? []).map((p) => [p.visitor_id, p]));
  const cartMap = new Map((carts ?? []).map((c) => [c.session_id, c]));
  const checkoutMap = new Map((checkouts ?? []).map((c) => [c.session_id, c]));
  const journeyMap = new Map((journeys ?? []).map((j) => [j.session_id, j]));

  let enriched = (sessions ?? []).map((s) => {
    const profile = profileMap.get(s.visitor_id);
    const cart = cartMap.get(s.session_id);
    const checkout = checkoutMap.get(s.session_id);
    const journey = journeyMap.get(s.session_id);

    return {
      ...s,
      customer_name: profile?.customer_name ?? null,
      customer_email: profile?.customer_email ?? null,
      customer_phone: profile?.customer_phone ?? null,
      firebase_uid: profile?.firebase_uid ?? s.customer_id,
      cart_value: Number(cart?.cart_value ?? 0),
      cart_item_count: cart?.item_count ?? 0,
      cart_status: cart?.status ?? null,
      checkout_step: checkout?.checkout_step ?? null,
      checkout_status: checkout?.checkout_status ?? null,
      journey_status: journey?.journey_status ?? "browsing",
      converted: journey?.converted ?? false,
    };
  });

  if (filter === "active_carts") {
    enriched = enriched.filter((v) => v.cart_status === "active" && v.cart_value > 0);
  } else if (filter === "checkout") {
    enriched = enriched.filter((v) => v.checkout_status === "in_progress" || v.checkout_status === "payment_attempted");
  } else if (filter === "abandoned_carts") {
    enriched = enriched.filter((v) => v.cart_status === "abandoned");
  } else if (filter === "converted") {
    enriched = enriched.filter((v) => v.converted);
  }

  return NextResponse.json(
    { visitors: enriched },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
