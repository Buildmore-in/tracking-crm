import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { cleanCampaignLabel, normalizeTrafficSource } from "@/lib/analytics/attribution";
import { resolveDateWindow } from "@/lib/analytics/journey-filters";

export async function GET(request: Request) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "30d";
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");
  const sourceFilter = searchParams.get("source") ?? "all";

  const { startIso, endIso } = resolveDateWindow({ dateRange: range, startDate, endDate });
  const supabase = createSupabaseAdminClient();

  let sessionsQuery = supabase
    .from("visitor_sessions")
    .select("session_id, visitor_id, source, medium, campaign, referrer, entry_page, started_at")
    .limit(5000);
  if (startIso) sessionsQuery = sessionsQuery.gte("started_at", startIso);
  if (endIso) sessionsQuery = sessionsQuery.lte("started_at", endIso);

  const [{ data: sessions }, { data: paymentAttempts }, { data: orders }, { data: carts }] =
    await Promise.all([
      sessionsQuery,
      supabase
        .from("payment_attempts")
        .select("attempt_id, session_id, external_order_id, payment_status, amount, refunded_amount")
        .limit(5000),
      supabase
        .from("orders")
        .select("external_order_id, session_id, order_value, payment_status")
        .limit(5000),
      supabase.from("cart_snapshots").select("session_id, status").limit(5000),
    ]);

  // Group verified payment attempts by session_id (deduplicated by attempt_id)
  const attemptsBySession = new Map<
    string,
    { attempts: number; successful: number; failed: number; verifiedRevenue: number }
  >();
  const seenAttempts = new Set<string>();
  const ordersCoveredByAttempts = new Set<string>();

  for (const p of paymentAttempts ?? []) {
    if (!p.session_id || seenAttempts.has(p.attempt_id)) continue;
    seenAttempts.add(p.attempt_id);
    ordersCoveredByAttempts.add(p.external_order_id);

    const entry = attemptsBySession.get(p.session_id) ?? {
      attempts: 0,
      successful: 0,
      failed: 0,
      verifiedRevenue: 0,
    };
    entry.attempts += 1;
    if (p.payment_status === "successful") {
      entry.successful += 1;
      entry.verifiedRevenue += Number(p.amount ?? 0);
    } else if (p.payment_status === "partially_refunded") {
      entry.successful += 1;
      entry.verifiedRevenue += Math.max(0, Number(p.amount ?? 0) - Number(p.refunded_amount ?? 0));
    } else if (p.payment_status === "failed") {
      entry.failed += 1;
    }
    attemptsBySession.set(p.session_id, entry);
  }

  // Fallback for verified paid orders that predate payment_attempts
  for (const ord of orders ?? []) {
    if (!ord.session_id || ordersCoveredByAttempts.has(ord.external_order_id)) continue;
    ordersCoveredByAttempts.add(ord.external_order_id);
    const isPaid = ord.payment_status === "paid" || ord.payment_status === "captured";
    const entry = attemptsBySession.get(ord.session_id) ?? {
      attempts: 0,
      successful: 0,
      failed: 0,
      verifiedRevenue: 0,
    };
    entry.attempts += 1;
    if (isPaid) {
      entry.successful += 1;
      entry.verifiedRevenue += Number(ord.order_value ?? 0);
    }
    attemptsBySession.set(ord.session_id, entry);
  }

  const cartMap = new Map((carts ?? []).map((c) => [c.session_id, c]));

  const sourceMap = new Map<
    string,
    {
      source: string;
      sessions: number;
      paymentAttempts: number;
      successfulPayments: number;
      failedPayments: number;
      revenue: number;
      abandonedCarts: number;
    }
  >();

  const campaignMap = new Map<
    string,
    {
      campaign: string;
      campaignId: string | null;
      source: string;
      medium: string;
      sessions: number;
      paymentAttempts: number;
      successfulPayments: number;
      revenue: number;
    }
  >();

  const filteredVisitorIds = new Set<string>();
  let totalSessions = 0;
  let totalAttempts = 0;
  let totalSuccessful = 0;
  let totalFailed = 0;
  let totalRevenue = 0;
  let totalCarts = 0;
  let totalAbandonedCarts = 0;

  for (const s of sessions ?? []) {
    const normalizedSource = normalizeTrafficSource({
      source: s.source,
      medium: s.medium,
      campaign: s.campaign,
      referrer: s.referrer,
      entryPage: s.entry_page,
    });

    if (sourceFilter !== "all" && normalizedSource !== sourceFilter) {
      continue;
    }

    const med = s.medium && s.medium !== "none" ? s.medium : "—";
    const pay = attemptsBySession.get(s.session_id);
    const c = cartMap.get(s.session_id);

    const attempts = pay?.attempts ?? 0;
    const successful = pay?.successful ?? 0;
    const failed = pay?.failed ?? 0;
    const rev = pay?.verifiedRevenue ?? 0;
    const hasCart = Boolean(c);
    const abandoned = c?.status === "abandoned" ? 1 : 0;

    totalSessions += 1;
    filteredVisitorIds.add(s.visitor_id);
    totalAttempts += attempts;
    totalSuccessful += successful;
    totalFailed += failed;
    totalRevenue += rev;
    if (hasCart) totalCarts += 1;
    totalAbandonedCarts += abandoned;

    const srcEntry = sourceMap.get(normalizedSource) ?? {
      source: normalizedSource,
      sessions: 0,
      paymentAttempts: 0,
      successfulPayments: 0,
      failedPayments: 0,
      revenue: 0,
      abandonedCarts: 0,
    };
    srcEntry.sessions += 1;
    srcEntry.paymentAttempts += attempts;
    srcEntry.successfulPayments += successful;
    srcEntry.failedPayments += failed;
    srcEntry.revenue += rev;
    srcEntry.abandonedCarts += abandoned;
    sourceMap.set(normalizedSource, srcEntry);

    if (s.campaign) {
      const cleaned = cleanCampaignLabel(s.campaign);
      const campKey = `${cleaned.label}:${normalizedSource}:${med}`;
      const campEntry = campaignMap.get(campKey) ?? {
        campaign: cleaned.label,
        campaignId: cleaned.rawId,
        source: normalizedSource,
        medium: med,
        sessions: 0,
        paymentAttempts: 0,
        successfulPayments: 0,
        revenue: 0,
      };
      campEntry.sessions += 1;
      campEntry.paymentAttempts += attempts;
      campEntry.successfulPayments += successful;
      campEntry.revenue += rev;
      campaignMap.set(campKey, campEntry);
    }
  }

  const eligibleAttempts = totalSuccessful + totalFailed;
  const bySource = Array.from(sourceMap.values())
    .map((s) => ({
      ...s,
      conversionRate:
        s.sessions > 0 ? Number(((s.successfulPayments / s.sessions) * 100).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.sessions - a.sessions);

  const byCampaign = Array.from(campaignMap.values())
    .map((c) => ({
      ...c,
      conversionRate:
        c.sessions > 0 ? Number(((c.successfulPayments / c.sessions) * 100).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.sessions - a.sessions);

  return NextResponse.json({
    summary: {
      totalSessions,
      totalVisitors: filteredVisitorIds.size,
      paymentAttempts: totalAttempts,
      successfulPayments: totalSuccessful,
      paymentConversionRate:
        totalSessions > 0 ? Number(((totalSuccessful / totalSessions) * 100).toFixed(2)) : 0,
      verifiedRevenue: Number(totalRevenue.toFixed(2)),
      failedPaymentRate:
        eligibleAttempts > 0 ? Number(((totalFailed / eligibleAttempts) * 100).toFixed(2)) : 0,
      abandonedCarts: totalAbandonedCarts,
      cartAbandonmentRate:
        totalCarts > 0 ? Number(((totalAbandonedCarts / totalCarts) * 100).toFixed(2)) : 0,
    },
    bySource,
    byCampaign,
    adSpendIntegrated: false,
  });
}
