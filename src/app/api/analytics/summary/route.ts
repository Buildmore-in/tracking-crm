import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { resolveDateWindow } from "@/lib/analytics/journey-filters";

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
  const { startIso: startOfDay } = resolveDateWindow({ dateRange: "today" });
  const dayStart = startOfDay ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();

  const [
    activeVisitorsRes,
    sessionsTodayRes,
    pageViewsTodayRes,
    authEventsTodayRes,
    activeCartsRes,
    checkoutSessionsRes,
    paymentAttemptsTodayRes,
    ordersTodayRes,
  ] = await Promise.all([
    supabase
      .from("visitor_sessions")
      .select("visitor_id")
      .gte("last_activity_at", fiveMinutesAgo)
      .is("ended_at", null),
    supabase
      .from("visitor_sessions")
      .select("visitor_id, session_id, customer_id")
      .gte("started_at", dayStart),
    supabase
      .from("behaviour_events")
      .select("id", { count: "exact", head: true })
      .eq("event_name", "page_view")
      .gte("occurred_at", dayStart),
    supabase
      .from("behaviour_events")
      .select("session_id")
      .eq("event_name", "authenticated")
      .gte("occurred_at", dayStart),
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
      .from("payment_attempts")
      .select("attempt_id, external_order_id, payment_status, amount, refunded_amount")
      .in("payment_status", ["successful", "partially_refunded"])
      .gte("created_at", dayStart),
    supabase
      .from("orders")
      .select("external_order_id, order_value, payment_status")
      .in("payment_status", ["paid", "captured"])
      .gte("confirmed_at", dayStart),
  ]);

  const activeVisitors = new Set((activeVisitorsRes.data ?? []).map((r) => r.visitor_id)).size;
  const sessionsToday = sessionsTodayRes.data?.length ?? 0;
  const visitorsToday = new Set((sessionsTodayRes.data ?? []).map((r) => r.visitor_id)).size;
  const pageViewsToday = pageViewsTodayRes.count ?? 0;
  const loginSessionIds = new Set<string>([
    ...(sessionsTodayRes.data ?? []).filter((s) => Boolean(s.customer_id)).map((s) => s.session_id),
    ...(authEventsTodayRes.data ?? []).map((e) => e.session_id),
  ]);
  const totalLoginsToday = loginSessionIds.size;
  const activeCarts = activeCartsRes.count ?? 0;
  const checkoutSessions = checkoutSessionsRes.count ?? 0;

  // Deduplicate verified paid orders across payment_attempts and orders fallback
  const paidOrderIds = new Set<string>();
  const seenAttempts = new Set<string>();
  let revenueToday = 0;

  for (const p of paymentAttemptsTodayRes.data ?? []) {
    if (seenAttempts.has(p.attempt_id)) continue;
    seenAttempts.add(p.attempt_id);
    paidOrderIds.add(p.external_order_id);
    if (p.payment_status === "successful") {
      revenueToday += Number(p.amount ?? 0);
    } else if (p.payment_status === "partially_refunded") {
      revenueToday += Math.max(0, Number(p.amount ?? 0) - Number(p.refunded_amount ?? 0));
    }
  }

  for (const o of ordersTodayRes.data ?? []) {
    if (paidOrderIds.has(o.external_order_id)) continue;
    paidOrderIds.add(o.external_order_id);
    revenueToday += Number(o.order_value ?? 0);
  }

  const ordersToday = paidOrderIds.size;
  const conversionRate =
    sessionsToday > 0 ? Number(((ordersToday / sessionsToday) * 100).toFixed(2)) : 0;

  return NextResponse.json({
    activeVisitors,
    visitorsToday,
    sessionsToday,
    pageViewsToday,
    totalLoginsToday,
    activeCarts,
    checkoutSessions,
    ordersToday,
    revenueToday: Number(revenueToday.toFixed(2)),
    conversionRate,
    computedAt: now.toISOString(),
  });
}
