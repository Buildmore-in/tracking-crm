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
  const [{ data: sessions }, { data: journeys }, { data: carts }] = await Promise.all([
    supabase.from("visitor_sessions").select("session_id, source, medium, campaign").limit(5000),
    supabase.from("customer_journeys").select("session_id, converted, revenue").limit(5000),
    supabase.from("cart_snapshots").select("session_id, status").limit(5000),
  ]);

  const journeyMap = new Map((journeys ?? []).map((j) => [j.session_id, j]));
  const cartMap = new Map((carts ?? []).map((c) => [c.session_id, c]));

  const sourceMap = new Map<
    string,
    { source: string; sessions: number; conversions: number; revenue: number; abandonedCarts: number }
  >();
  const campaignMap = new Map<
    string,
    { campaign: string; source: string; medium: string; sessions: number; conversions: number; revenue: number }
  >();

  for (const s of sessions ?? []) {
    const src = s.source || "direct";
    const med = s.medium || "none";
    const camp = s.campaign || "(none)";
    const j = journeyMap.get(s.session_id);
    const c = cartMap.get(s.session_id);
    const converted = Boolean(j?.converted);
    const rev = Number(j?.revenue ?? 0);
    const abandoned = c?.status === "abandoned" ? 1 : 0;

    const srcEntry = sourceMap.get(src) ?? {
      source: src,
      sessions: 0,
      conversions: 0,
      revenue: 0,
      abandonedCarts: 0,
    };
    srcEntry.sessions += 1;
    if (converted) srcEntry.conversions += 1;
    srcEntry.revenue += rev;
    srcEntry.abandonedCarts += abandoned;
    sourceMap.set(src, srcEntry);

    if (s.campaign) {
      const campKey = `${camp}:${src}:${med}`;
      const campEntry = campaignMap.get(campKey) ?? {
        campaign: camp,
        source: src,
        medium: med,
        sessions: 0,
        conversions: 0,
        revenue: 0,
      };
      campEntry.sessions += 1;
      if (converted) campEntry.conversions += 1;
      campEntry.revenue += rev;
      campaignMap.set(campKey, campEntry);
    }
  }

  return NextResponse.json({
    bySource: Array.from(sourceMap.values()).sort((a, b) => b.sessions - a.sessions),
    byCampaign: Array.from(campaignMap.values()).sort((a, b) => b.sessions - a.sessions),
    adSpendIntegrated: false,
  });
}
