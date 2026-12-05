import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { normalizeTrafficSource } from "@/lib/analytics/attribution";
import { normalizePathOnly, resolveDateWindow } from "@/lib/analytics/journey-filters";
import { formatPageLabel } from "@/lib/analytics/formatting";

export async function GET(request: Request) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const pageUrlFilter = searchParams.get("pageUrl") ?? "all";
  const dateRange = searchParams.get("dateRange") ?? "30d";
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");
  const deviceFilter = searchParams.get("device") ?? "desktop";
  const categoryFilter = searchParams.get("category") ?? "all";
  const sourceFilter = searchParams.get("source") ?? "all";

  const { startIso, endIso } = resolveDateWindow({ dateRange, startDate, endDate });
  const supabase = createSupabaseAdminClient();

  let clicksQuery = supabase
    .from("session_replay_events")
    .select(
      "id, visitor_id, session_id, page_url, x, y, viewport_width, viewport_height, target_selector, payload, occurred_at"
    )
    .eq("event_type", "click")
    .order("occurred_at", { ascending: false })
    .limit(3000);
  if (startIso) clicksQuery = clicksQuery.gte("occurred_at", startIso);
  if (endIso) clicksQuery = clicksQuery.lte("occurred_at", endIso);

  let sessionsQuery = supabase
    .from("visitor_sessions")
    .select("session_id, device_type, source, medium, campaign, referrer, entry_page")
    .limit(3000);
  if (startIso) sessionsQuery = sessionsQuery.gte("started_at", startIso);
  if (endIso) sessionsQuery = sessionsQuery.lte("started_at", endIso);

  let eventsQuery = supabase
    .from("behaviour_events")
    .select("session_id, event_name, page_url, product_name, category")
    .in("event_name", ["product_viewed", "add_to_cart"])
    .limit(3000);
  if (startIso) eventsQuery = eventsQuery.gte("occurred_at", startIso);
  if (endIso) eventsQuery = eventsQuery.lte("occurred_at", endIso);

  const [{ data: clicksData }, { data: sessionsData }, { data: productEventsData }] =
    await Promise.all([clicksQuery, sessionsQuery, eventsQuery]);

  const sessionMap = new Map(
    (sessionsData ?? []).map((s) => [
      s.session_id,
      {
        device_type: s.device_type ?? "desktop",
        normalizedSource: normalizeTrafficSource({
          source: s.source,
          medium: s.medium,
          campaign: s.campaign,
          referrer: s.referrer,
          entryPage: s.entry_page,
        }),
      },
    ])
  );

  const sessionCategories = new Map<string, Set<string>>();
  const addCartSessions = new Set<string>();
  const productClicksByName = new Map<string, number>();

  for (const pe of productEventsData ?? []) {
    if (pe.event_name === "add_to_cart") {
      addCartSessions.add(pe.session_id);
    }
    if (pe.category) {
      const cats = sessionCategories.get(pe.session_id) ?? new Set<string>();
      cats.add(pe.category);
      sessionCategories.set(pe.session_id, cats);
    }
    if (pe.product_name) {
      productClicksByName.set(
        pe.product_name,
        (productClicksByName.get(pe.product_name) ?? 0) + 1
      );
    }
  }

  const allClicks = clicksData ?? [];
  const availablePages = Array.from(
    new Set(allClicks.map((c) => normalizePathOnly(c.page_url)))
  ).sort();
  const availableCategories = Array.from(
    new Set((productEventsData ?? []).map((p) => p.category).filter((c): c is string => Boolean(c)))
  ).sort();

  const filteredClicks = allClicks.filter((c) => {
    const sess = sessionMap.get(c.session_id);
    const clickDevice =
      sess?.device_type ??
      (c.viewport_width && c.viewport_width <= 640
        ? "mobile"
        : c.viewport_width && c.viewport_width <= 1024
          ? "tablet"
          : "desktop");

    // Never mix desktop and mobile coordinates
    if (deviceFilter !== "all" && clickDevice !== deviceFilter) return false;
    if (sourceFilter !== "all" && (sess?.normalizedSource ?? "Unknown") !== sourceFilter) {
      return false;
    }
    if (pageUrlFilter !== "all" && normalizePathOnly(c.page_url) !== pageUrlFilter) {
      return false;
    }
    if (categoryFilter !== "all") {
      const cats = sessionCategories.get(c.session_id);
      if (!cats || !cats.has(categoryFilter)) return false;
    }
    return true;
  });

  const totalClicks = filteredClicks.length;
  const elementMap = new Map<
    string,
    { element: string; category: string; clicks: number; sessions: Set<string> }
  >();
  const pageCountMap = new Map<string, number>();
  const pointClustersMap = new Map<
    string,
    { xPct: number; yPct: number; element: string; pageName: string; clicks: number; sessions: Set<string> }
  >();

  let clicksLeadingToCart = 0;

  for (const c of filteredClicks) {
    const payload = (c.payload ?? {}) as Record<string, unknown>;
    const label =
      (typeof payload.element_label === "string" && payload.element_label) ||
      c.target_selector ||
      "Interactive Element";
    const elCat =
      (typeof payload.element_category === "string" && payload.element_category) || "UI Action";

    const existingEl = elementMap.get(label) ?? {
      element: label,
      category: elCat,
      clicks: 0,
      sessions: new Set<string>(),
    };
    existingEl.clicks += 1;
    existingEl.sessions.add(c.session_id);
    elementMap.set(label, existingEl);

    const pagePath = normalizePathOnly(c.page_url);
    pageCountMap.set(pagePath, (pageCountMap.get(pagePath) ?? 0) + 1);

    if (addCartSessions.has(c.session_id)) {
      clicksLeadingToCart += 1;
    }

    if (c.x !== null && c.y !== null && c.viewport_width && c.viewport_height) {
      const xPct = Math.min(98, Math.max(2, Math.round((Number(c.x) / c.viewport_width) * 100)));
      const yPct = Math.min(98, Math.max(2, Math.round((Number(c.y) / c.viewport_height) * 100)));
      // Bucket to 5% grid cells for clean point clustering
      const bx = Math.round(xPct / 5) * 5;
      const by = Math.round(yPct / 5) * 5;
      const key = `${pagePath}:${bx}:${by}:${label}`;
      const cluster = pointClustersMap.get(key) ?? {
        xPct: bx,
        yPct: by,
        element: label,
        pageName: formatPageLabel(pagePath),
        clicks: 0,
        sessions: new Set<string>(),
      };
      cluster.clicks += 1;
      cluster.sessions.add(c.session_id);
      pointClustersMap.set(key, cluster);
    }
  }

  const elementMetrics = Array.from(elementMap.values())
    .map((e) => ({
      element: e.element,
      category: e.category,
      clicks: e.clicks,
      uniqueSessions: e.sessions.size,
      clickRate: totalClicks > 0 ? Number(((e.clicks / totalClicks) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 25);

  const pointClusters = Array.from(pointClustersMap.values())
    .map((p) => ({
      xPct: p.xPct,
      yPct: p.yPct,
      element: p.element,
      pageName: p.pageName,
      clicks: p.clicks,
      uniqueSessions: p.sessions.size,
      percentage: totalClicks > 0 ? Number(((p.clicks / totalClicks) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 40);

  const topPage = Array.from(pageCountMap.entries()).sort((a, b) => b[1] - a[1])[0];
  const topProduct = Array.from(productClicksByName.entries()).sort((a, b) => b[1] - a[1])[0];
  const topCategory = availableCategories[0] ?? null;

  return NextResponse.json({
    summary: {
      totalClicks,
      mostClickedPage: topPage ? `${formatPageLabel(topPage[0])} (${topPage[1]})` : "—",
      mostClickedElement: elementMetrics[0]
        ? `${elementMetrics[0].element} (${elementMetrics[0].clicks})`
        : "—",
      mostClickedProduct: topProduct ? `${topProduct[0]} (${topProduct[1]})` : "—",
      mostClickedCategory: topCategory ?? "—",
      mostClickedAction: elementMetrics[0]?.category ?? "—",
      clicksLeadingToCart,
    },
    elementMetrics,
    pointClusters,
    availablePages: availablePages.map((p) => ({ path: p, label: formatPageLabel(p) })),
    availableCategories,
  });
}
