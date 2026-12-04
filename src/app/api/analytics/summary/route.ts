import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const supabase = createSupabaseAdminClient();
  const now = new Date();
  const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000).toISOString();
  const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();

  const [
    activeVisitorsRes,
    sessionsTodayRes,
    pageViewsTodayRes,
    activeCartsRes,
    checkoutSessionsRes,
    ordersTodayRes,
  ] = await Promise.all([
    supabase
      .from("visitor_sessions")
      .select("visitor_id")
      .gte("last_activity_at", fiveMinutesAgo)
      .is("ended_at", null),
    supabase
      .from("visitor_sessions")
      .select("visitor_id, session_id")
      .gte("started_at", startOfDay),
    supabase
      .from("behaviour_events")
      .select("id", { count: "exact", head: true })
      .eq("event_name", "page_view")
      .gte("occurred_at", startOfDay),
    supabase
      .from("cart_snapshots")
      .select("id", { count: "exact", head: true })
      .eq("status", "active")
      .gt("item_count", 0),
    supabase
      .from("checkout_sessions")
      .select("id", { count: "exact", head: true })
      .in("checkout_status", ["in_progress", "payment_attempted"]),
    supabase
      .from("orders")
      .select("order_value")
      .gte("confirmed_at", startOfDay),
  ]);

  const activeVisitors = new Set((activeVisitorsRes.data ?? []).map((r) => r.visitor_id)).size;
  const sessionsToday = sessionsTodayRes.data?.length ?? 0;
  const visitorsToday = new Set((sessionsTodayRes.data ?? []).map((r) => r.visitor_id)).size;
  const pageViewsToday = pageViewsTodayRes.count ?? 0;
  const activeCarts = activeCartsRes.count ?? 0;
  const checkoutSessions = checkoutSessionsRes.count ?? 0;
  const ordersToday = ordersTodayRes.data?.length ?? 0;
  const revenueToday = (ordersTodayRes.data ?? []).reduce(
    (sum, o) => sum + Number(o.order_value ?? 0),
    0
  );
  const conversionRate =
    sessionsToday > 0 ? Number(((ordersToday / sessionsToday) * 100).toFixed(2)) : 0;

  return NextResponse.json({
    activeVisitors,
    visitorsToday,
    sessionsToday,
    pageViewsToday,
    activeCarts,
    checkoutSessions,
    ordersToday,
    revenueToday,
    conversionRate,
    computedAt: now.toISOString(),
  });
}
