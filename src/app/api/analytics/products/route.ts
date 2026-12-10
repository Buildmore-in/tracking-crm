import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { cleanText, formatSlugToTitle } from "@/lib/analytics/formatting";

interface ProductStat {
  product_id: string;
  product_name: string;
  category: string;
  brand: string;
  views: number;
  adds: number;
  removes: number;
  purchases: number;
}

function extractProductSlug(pageUrl: string | null | undefined): string | null {
  if (!pageUrl) return null;
  const path = pageUrl.split("?")[0]?.split("#")[0] ?? "";
  if (!path.startsWith("/p/")) return null;
  const slug = path.slice(3).replace(/\/+$/, "").trim();
  return slug || null;
}

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const supabase = createSupabaseAdminClient();
  const [{ data: events }, { data: carts }, { data: orders }] = await Promise.all([
    supabase
      .from("behaviour_events")
      .select("event_id, session_id, event_name, page_url, page_title, product_id, product_name, category, brand, quantity, event_properties")
      .in("event_name", [
        "product_view",
        "product_viewed",
        "search",
        "product_searched",
        "add_to_cart",
        "remove_from_cart",
        "page_view",
      ])
      .order("occurred_at", { ascending: false })
      .limit(10000),
    supabase
      .from("cart_snapshots")
      .select("session_id, status, item_count, items")
      .neq("status", "cleared")
      .gt("item_count", 0)
      .limit(5000),
    supabase.from("orders").select("products").limit(2000),
  ]);

  const productMap = new Map<string, ProductStat>();
  const searchTerms = new Map<string, { term: string; count: number; zeroResults: number }>();
  const brandMap = new Map<string, { brand: string; views: number; adds: number }>();
  const categoryMap = new Map<string, { category: string; views: number; adds: number }>();

  const ensureProduct = (
    id: string,
    name?: string | null,
    category?: string | null,
    brand?: string | null
  ) => {
    const cleanName = cleanText(name) || formatSlugToTitle(id);
    const cleanCat = cleanText(category) || "Uncategorized";
    const cleanBrand = cleanText(brand) || "Unbranded";

    const existing = productMap.get(id);
    if (existing) {
      if (existing.product_name === id || existing.product_name === formatSlugToTitle(id)) {
        if (cleanName) existing.product_name = cleanName;
      }
      if (existing.category === "Uncategorized" && cleanCat !== "Uncategorized") {
        existing.category = cleanCat;
      }
      if (existing.brand === "Unbranded" && cleanBrand !== "Unbranded") {
        existing.brand = cleanBrand;
      }
      return existing;
    }

    const created: ProductStat = {
      product_id: id,
      product_name: cleanName || id,
      category: cleanCat,
      brand: cleanBrand,
      views: 0,
      adds: 0,
      removes: 0,
      purchases: 0,
    };
    productMap.set(id, created);
    return created;
  };

  const seenEventIds = new Set<string>();
  const viewedSessionProducts = new Set<string>();
  const addedSessionProducts = new Set<string>();
  const deferredProductPageViews: Array<{
    session_id: string;
    product_id: string;
    product_name: string | null;
    category: string | null;
    brand: string | null;
  }> = [];

  for (const evt of events ?? []) {
    if (evt.event_id && seenEventIds.has(evt.event_id)) continue;
    if (evt.event_id) seenEventIds.add(evt.event_id);

    if (evt.event_name === "search" || evt.event_name === "product_searched") {
      const props = (evt.event_properties ?? {}) as Record<string, unknown>;
      const term = String(props.query ?? props.search_term ?? props.term ?? "").trim();
      if (term) {
        const entry = searchTerms.get(term) ?? { term, count: 0, zeroResults: 0 };
        entry.count += 1;
        if (Number(props.results_count ?? -1) === 0) {
          entry.zeroResults += 1;
        }
        searchTerms.set(term, entry);
      }
      continue;
    }

    if (evt.event_name === "page_view") {
      const slug = evt.product_id || extractProductSlug(evt.page_url);
      if (slug) {
        deferredProductPageViews.push({
          session_id: evt.session_id,
          product_id: slug,
          product_name: evt.product_name ?? evt.page_title ?? null,
          category: evt.category ?? null,
          brand: evt.brand ?? null,
        });
      }
      continue;
    }

    const pid = evt.product_id || extractProductSlug(evt.page_url);
    if (!pid) continue;

    const stat = ensureProduct(pid, evt.product_name, evt.category, evt.brand);

    if (evt.event_name === "product_view" || evt.event_name === "product_viewed") {
      stat.views += 1;
      viewedSessionProducts.add(`${evt.session_id}:${pid}`);
      const brandEntry = brandMap.get(stat.brand) ?? { brand: stat.brand, views: 0, adds: 0 };
      brandEntry.views += 1;
      brandMap.set(stat.brand, brandEntry);

      const catEntry = categoryMap.get(stat.category) ?? { category: stat.category, views: 0, adds: 0 };
      catEntry.views += 1;
      categoryMap.set(stat.category, catEntry);
    } else if (evt.event_name === "add_to_cart") {
      const qty = Math.max(1, Number(evt.quantity ?? 1));
      stat.adds += qty;
      addedSessionProducts.add(`${evt.session_id}:${pid}`);
      const brandEntry = brandMap.get(stat.brand) ?? { brand: stat.brand, views: 0, adds: 0 };
      brandEntry.adds += qty;
      brandMap.set(stat.brand, brandEntry);

      const catEntry = categoryMap.get(stat.category) ?? { category: stat.category, views: 0, adds: 0 };
      catEntry.adds += qty;
      categoryMap.set(stat.category, catEntry);
    } else if (evt.event_name === "remove_from_cart") {
      stat.removes += Math.max(1, Number(evt.quantity ?? 1));
    }
  }

  // Count /p/ page_view events only when no explicit product_view event was logged for that session+product
  for (const pv of deferredProductPageViews) {
    const key = `${pv.session_id}:${pv.product_id}`;
    if (viewedSessionProducts.has(key)) continue;
    viewedSessionProducts.add(key);

    const stat = ensureProduct(pv.product_id, pv.product_name, pv.category, pv.brand);
    stat.views += 1;

    const brandEntry = brandMap.get(stat.brand) ?? { brand: stat.brand, views: 0, adds: 0 };
    brandEntry.views += 1;
    brandMap.set(stat.brand, brandEntry);

    const catEntry = categoryMap.get(stat.category) ?? { category: stat.category, views: 0, adds: 0 };
    catEntry.views += 1;
    categoryMap.set(stat.category, catEntry);
  }

  // Enrich product adds and metadata from real cart_snapshots.items when add_to_cart wasn't fired
  for (const cart of carts ?? []) {
    const items = Array.isArray(cart.items) ? cart.items : [];
    for (const rawItem of items) {
      const item = rawItem as {
        product_id?: string;
        product_name?: string;
        category?: string;
        brand?: string;
        quantity?: number;
      };
      if (!item?.product_id) continue;
      const stat = ensureProduct(item.product_id, item.product_name, item.category, item.brand);
      const key = `${cart.session_id}:${item.product_id}`;
      if (!addedSessionProducts.has(key)) {
        addedSessionProducts.add(key);
        const qty = Math.max(1, Number(item.quantity ?? 1));
        stat.adds += qty;

        const brandEntry = brandMap.get(stat.brand) ?? { brand: stat.brand, views: 0, adds: 0 };
        brandEntry.adds += qty;
        brandMap.set(stat.brand, brandEntry);

        const catEntry = categoryMap.get(stat.category) ?? { category: stat.category, views: 0, adds: 0 };
        catEntry.adds += qty;
        categoryMap.set(stat.category, catEntry);
      }
    }
  }

  for (const ord of orders ?? []) {
    const items = Array.isArray(ord.products) ? ord.products : [];
    for (const item of items) {
      if (!item?.product_id) continue;
      const stat = ensureProduct(item.product_id, item.product_name, item.category, item.brand);
      stat.purchases += Number(item.quantity ?? 1);
    }
  }

  const products = Array.from(productMap.values());
  const mostViewed = [...products].sort((a, b) => b.views - a.views).slice(0, 15);
  const mostAdded = [...products].filter((p) => p.adds > 0).sort((a, b) => b.adds - a.adds).slice(0, 15);
  const mostRemoved = [...products].filter((p) => p.removes > 0).sort((a, b) => b.removes - a.removes).slice(0, 15);
  const highViewLowAdd = products
    .filter((p) => p.views >= 5 && p.adds / Math.max(p.views, 1) < 0.1)
    .sort((a, b) => b.views - a.views)
    .slice(0, 10);
  const highAddLowPurchase = products
    .filter((p) => p.adds >= 2 && p.purchases / Math.max(p.adds, 1) < 0.2)
    .sort((a, b) => b.adds - a.adds)
    .slice(0, 10);

  const searches = Array.from(searchTerms.values()).sort((a, b) => b.count - a.count);

  return NextResponse.json({
    mostViewed,
    mostAdded,
    mostRemoved,
    highViewLowAdd,
    highAddLowPurchase,
    mostSearched: searches.slice(0, 15),
    zeroResultSearches: searches.filter((s) => s.zeroResults > 0).slice(0, 15),
    brandComparison: Array.from(brandMap.values()).sort((a, b) => b.views - a.views).slice(0, 15),
    categoryComparison: Array.from(categoryMap.values()).sort((a, b) => b.views - a.views).slice(0, 15),
  });
}
