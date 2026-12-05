import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { resolveDateWindow } from "@/lib/analytics/journey-filters";
import { computePaymentMetrics } from "@/lib/analytics/payment-metrics";

export async function GET(request: Request) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const dateRange = searchParams.get("dateRange") ?? "30d";
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");
  const statusFilter = searchParams.get("status") ?? "all";
  const methodFilter = searchParams.get("method") ?? "all";
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();

  const { startIso, endIso } = resolveDateWindow({ dateRange, startDate, endDate });
  const supabase = createSupabaseAdminClient();

  let query = supabase
    .from("payment_attempts")
    .select("*")
    .order("verified_at", { ascending: false })
    .limit(500);

  if (startIso) query = query.gte("verified_at", startIso);
  if (endIso) query = query.lte("verified_at", endIso);

  const { data: rawAttempts, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const visitorIds = Array.from(
    new Set((rawAttempts ?? []).map((a) => a.visitor_id).filter((v): v is string => Boolean(v)))
  );

  const { data: profiles } = visitorIds.length
    ? await supabase
        .from("visitor_profiles")
        .select("visitor_id, firebase_uid, customer_name, customer_email")
        .in("visitor_id", visitorIds)
    : { data: [] };

  const profileMap = new Map((profiles ?? []).map((p) => [p.visitor_id, p]));

  const enriched = (rawAttempts ?? []).map((a) => {
    const profile = a.visitor_id ? profileMap.get(a.visitor_id) : undefined;
    return {
      ...a,
      amount: Number(a.amount ?? 0),
      refunded_amount: Number(a.refunded_amount ?? 0),
      customer_name: profile?.customer_name ?? null,
      customer_email: profile?.customer_email ?? null,
      firebase_uid: profile?.firebase_uid ?? a.customer_id ?? null,
    };
  });

  const filtered = enriched.filter((a) => {
    if (statusFilter !== "all" && a.payment_status !== statusFilter) return false;
    if (
      methodFilter !== "all" &&
      (a.payment_method ?? "").toLowerCase() !== methodFilter.toLowerCase()
    ) {
      return false;
    }
    if (q) {
      const match =
        a.external_order_id.toLowerCase().includes(q) ||
        a.attempt_id.toLowerCase().includes(q) ||
        (a.transaction_id ?? "").toLowerCase().includes(q) ||
        (a.visitor_id ?? "").toLowerCase().includes(q) ||
        (a.customer_name ?? "").toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  const metrics = computePaymentMetrics(filtered);
  const availableMethods = Array.from(
    new Set(enriched.map((a) => a.payment_method).filter((m): m is string => Boolean(m)))
  ).sort();

  return NextResponse.json({
    metrics,
    attempts: filtered,
    availableMethods,
    formulaNote:
      "Payment Success Rate = Successful Payments ÷ (Successful Payments + Failed Payments) × 100. Pending, initiated, and cancelled attempts are excluded from the denominator.",
  });
}
