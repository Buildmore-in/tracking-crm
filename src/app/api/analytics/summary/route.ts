import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { resolveDateWindow } from "@/lib/analytics/journey-filters";
import { computeSummaryMetrics } from "@/lib/analytics/summary-metrics";

export async function GET(request: Request) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "today";
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");

  const { startIso, endIso } = resolveDateWindow({ dateRange: range, startDate, endDate });
  const supabase = createSupabaseAdminClient();
  const now = new Date();
  const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000).toISOString();

  let sessionsQuery = supabase
    .from("visitor_sessions")
    .select("session_id, visitor_id, customer_id, started_at, last_activity_at")
    .limit(10000);
  if (startIso) sessionsQuery = sessionsQuery.gte("started_at", startIso);
  if (endIso) sessionsQuery = sessionsQuery.lte("started_at", endIso);

  let eventsQuery = supabase
    .from("behaviour_events")
    .select("event_id, visitor_id, session_id, customer_id, event_name, page_url")
    .limit(20000);
  if (startIso) eventsQuery = eventsQuery.gte("occurred_at", startIso);
  if (endIso) eventsQuery = eventsQuery.lte("occurred_at", endIso);

  let cartsQuery = supabase
    .from("cart_snapshots")
    .select("cart_id, status, item_count")
    .limit(5000);
  if (startIso) cartsQuery = cartsQuery.gte("updated_at", startIso);
  if (endIso) cartsQuery = cartsQuery.lte("updated_at", endIso);

  let paymentsQuery = supabase
    .from("payment_attempts")
    .select("attempt_id, external_order_id, visitor_id, customer_id, payment_status, amount, refunded_amount")
    .limit(5000);
  if (startIso) paymentsQuery = paymentsQuery.gte("created_at", startIso);
  if (endIso) paymentsQuery = paymentsQuery.lte("created_at", endIso);

  let ordersQuery = supabase
    .from("orders")
    .select("external_order_id, visitor_id, customer_id, order_value, payment_status")
    .in("payment_status", ["paid", "captured"])
    .limit(5000);
  if (startIso) ordersQuery = ordersQuery.gte("confirmed_at", startIso);
  if (endIso) ordersQuery = ordersQuery.lte("confirmed_at", endIso);

  const [
    activeVisitorsRes,
    activeCartsRes,
    checkoutSessionsRes,
    sessionsRes,
    eventsRes,
    cartsRes,
    paymentsRes,
    ordersRes,
  ] = await Promise.all([
    supabase
      .from("visitor_sessions")
      .select("visitor_id, customer_id")
      .gte("last_activity_at", fiveMinutesAgo)
      .is("ended_at", null),
    supabase
      .from("cart_snapshots")
      .select("id", { count: "exact", head: true })
      .eq("status", "active")
      .gt("item_count", 0),
    supabase
      .from("checkout_sessions")
      .select("id", { count: "exact", head: true })
      .in("checkout_status", ["in_progress", "payment_attempted"]),
    sessionsQuery,
    eventsQuery,
    cartsQuery,
    paymentsQuery,
    ordersQuery,
  ]);

  const sessions = sessionsRes.data ?? [];
  const events = eventsRes.data ?? [];
  const visitorIds = Array.from(
    new Set([...sessions.map((s) => s.visitor_id), ...events.map((e) => e.visitor_id)])
  );

  const { data: profiles } = visitorIds.length
    ? await supabase
      .from("visitor_profiles")
      .select("visitor_id, firebase_uid, first_seen_at")
      .in("visitor_id", visitorIds.slice(0, 5000))
    : { data: [] };

  const computed = computeSummaryMetrics({
    profiles: profiles ?? [],
    sessions,
    events,
    carts: cartsRes.data ?? [],
    payments: paymentsRes.data ?? [],
    orders: ordersRes.data ?? [],
    rangeStartIso: startIso,
  });

  const activeVisitors = new Set(
    (activeVisitorsRes.data ?? []).map((r) =>
      r.customer_id ? `cust:${r.customer_id}` : `vis:${r.visitor_id}`
    )
  ).size;

  return NextResponse.json(
    {
      range,
      activeVisitors,
      activeCarts: activeCartsRes.count ?? 0,
      checkoutSessions: checkoutSessionsRes.count ?? 0,
      // Detailed date-ranged metrics
      ...computed,
      // Backward-compatible aliases for existing consumers
      visitorsToday: computed.uniqueVisitors,
      sessionsToday: computed.totalSessions,
      pageViewsToday: computed.totalPageViews,
      totalLoginsToday: computed.totalLogins,
      ordersToday: computed.successfulPayments,
      revenueToday: computed.revenue,
      computedAt: now.toISOString(),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
