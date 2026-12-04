import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";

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

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const supabase = createSupabaseAdminClient();
  const [{ data: events }, { data: orders }] = await Promise.all([
    supabase
      .from("behaviour_events")
      .select("event_name, product_id, product_name, category, brand, quantity, event_properties")
      .in("event_name", ["product_viewed", "product_searched", "add_to_cart", "remove_from_cart"])
      .limit(5000),
    supabase.from("orders").select("products").limit(2000),
  ]);

  const productMap = new Map<string, ProductStat>();
  const searchTerms = new Map<string, { term: string; count: number; zeroResults: number }>();
  const brandMap = new Map<string, { brand: string; views: number; adds: number }>();
  const categoryMap = new Map<string, { category: string; views: number; adds: number }>();

  const ensureProduct = (id: string, name?: string | null, category?: string | null, brand?: string | null) => {
    const existing = productMap.get(id);
    if (existing) return existing;
    const created: ProductStat = {
      product_id: id,
      product_name: name || id,
      category: category || "Uncategorized",
      brand: brand || "Unbranded",
      views: 0,
      adds: 0,
      removes: 0,
      purchases: 0,
    };
    productMap.set(id, created);
    return created;
  };

  for (const evt of events ?? []) {
    if (evt.event_name === "product_searched") {
      const term = String(evt.event_properties?.query ?? evt.event_properties?.search_term ?? "").trim();
      if (term) {
        const entry = searchTerms.get(term) ?? { term, count: 0, zeroResults: 0 };
        entry.count += 1;
        if (Number(evt.event_properties?.results_count ?? -1) === 0) {
          entry.zeroResults += 1;
        }
        searchTerms.set(term, entry);
      }
      continue;
    }

    if (!evt.product_id) continue;
    const stat = ensureProduct(evt.product_id, evt.product_name, evt.category, evt.brand);
    if (evt.event_name === "product_viewed") stat.views += 1;
    if (evt.event_name === "add_to_cart") stat.adds += evt.quantity ?? 1;
    if (evt.event_name === "remove_from_cart") stat.removes += evt.quantity ?? 1;

    const brandKey = stat.brand;
    const brandEntry = brandMap.get(brandKey) ?? { brand: brandKey, views: 0, adds: 0 };
    if (evt.event_name === "product_viewed") brandEntry.views += 1;
    if (evt.event_name === "add_to_cart") brandEntry.adds += 1;
    brandMap.set(brandKey, brandEntry);

    const catKey = stat.category;
    const catEntry = categoryMap.get(catKey) ?? { category: catKey, views: 0, adds: 0 };
    if (evt.event_name === "product_viewed") catEntry.views += 1;
    if (evt.event_name === "add_to_cart") catEntry.adds += 1;
    categoryMap.set(catKey, catEntry);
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
  const mostAdded = [...products].sort((a, b) => b.adds - a.adds).slice(0, 15);
  const mostRemoved = [...products].sort((a, b) => b.removes - a.removes).slice(0, 15);
  const highViewLowAdd = products
    .filter((p) => p.views >= 5 && p.adds / Math.max(p.views, 1) < 0.1)
    .sort((a, b) => b.views - a.views)
    .slice(0, 10);
  const highAddLowPurchase = products
    .filter((p) => p.adds >= 3 && p.purchases / Math.max(p.adds, 1) < 0.2)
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
