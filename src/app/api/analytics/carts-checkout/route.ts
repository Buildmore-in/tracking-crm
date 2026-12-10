import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { DEFAULT_ABANDONMENT_WINDOW_MINUTES } from "@/lib/analytics";
import { cleanText } from "@/lib/analytics/formatting";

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
  const device = searchParams.get("device") ?? "all";
  const source = searchParams.get("source") ?? "all";
  const customerType = searchParams.get("customerType") ?? "all";

  const supabase = createSupabaseAdminClient();
  const { data: settingsRow } = await supabase
    .from("crm_settings")
    .select("cart_abandonment_window_minutes")
    .eq("id", "default")
    .maybeSingle();

  const abandonmentWindowMinutes =
    settingsRow?.cart_abandonment_window_minutes ?? DEFAULT_ABANDONMENT_WINDOW_MINUTES;
  const cutoffIso = new Date(Date.now() - abandonmentWindowMinutes * 60 * 1000).toISOString();

  const days = range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : null;
  const sinceIso = days ? new Date(Date.now() - days * 86400 * 1000).toISOString() : null;

  let sessionsQuery = supabase
    .from("visitor_sessions")
    .select("session_id, device_type, source, customer_id")
    .limit(10000);
  if (sinceIso) sessionsQuery = sessionsQuery.gte("last_activity_at", sinceIso);
  const { data: sessions } = await sessionsQuery;

  const matchingSessionIds = new Set(
    (sessions ?? [])
      .filter((s) => {
        if (device !== "all" && s.device_type !== device) return false;
        if (source !== "all" && (s.source ?? "direct") !== source) return false;
        if (customerType === "anonymous" && s.customer_id !== null) return false;
        if (customerType === "authenticated" && s.customer_id === null) return false;
        return true;
      })
      .map((s) => s.session_id)
  );

  let cartsQuery = supabase
    .from("cart_snapshots")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(5000);
  if (sinceIso) cartsQuery = cartsQuery.gte("updated_at", sinceIso);
  const { data: rawCarts } = await cartsQuery;

  const carts = (rawCarts ?? []).filter((c) => matchingSessionIds.has(c.session_id));

  let activeCarts = 0;
  let abandonedCarts = 0;
  let convertedCarts = 0;
  let totalCartValue = 0;
  let nonEmptyCartCount = 0;

  const cartProductMap = new Map<
    string,
    {
      product_id: string;
      product_name: string;
      category: string;
      brand: string;
      cartCount: number;
      totalQuantity: number;
      totalValue: number;
    }
  >();

  for (const cart of carts) {
    const isCleared = cart.status === "cleared" || Number(cart.item_count ?? 0) === 0;
    if (!isCleared) {
      totalCartValue += Number(cart.cart_value ?? 0);
      nonEmptyCartCount += 1;

      const items = Array.isArray(cart.items) ? cart.items : [];
      for (const rawItem of items) {
        const item = rawItem as {
          product_id?: string;
          product_name?: string;
          category?: string;
          brand?: string;
          quantity?: number;
          price?: number;
        };
        if (!item?.product_id) continue;
        const qty = Math.max(1, Number(item.quantity ?? 1));
        const val = Math.max(0, Number(item.price ?? 0)) * qty;
        const existing = cartProductMap.get(item.product_id) ?? {
          product_id: item.product_id,
          product_name: cleanText(item.product_name) || item.product_id,
          category: cleanText(item.category) || "Uncategorized",
          brand: cleanText(item.brand) || "Unbranded",
          cartCount: 0,
          totalQuantity: 0,
          totalValue: 0,
        };
        existing.cartCount += 1;
        existing.totalQuantity += qty;
        existing.totalValue = Number((existing.totalValue + val).toFixed(2));
        cartProductMap.set(item.product_id, existing);
      }
    }

    if (cart.status === "converted") {
      convertedCarts += 1;
    } else if (
      cart.status === "abandoned" ||
      (cart.status === "active" && cart.item_count > 0 && cart.updated_at < cutoffIso)
    ) {
      abandonedCarts += 1;
    } else if (cart.status === "active" && cart.item_count > 0) {
      activeCarts += 1;
    }
  }

  const totalCarts = carts.length;
  const cartAbandonmentRate =
    nonEmptyCartCount > 0 ? Number(((abandonedCarts / nonEmptyCartCount) * 100).toFixed(2)) : 0;
  const averageCartValue =
    nonEmptyCartCount > 0 ? Number((totalCartValue / nonEmptyCartCount).toFixed(2)) : 0;

  let eventsQuery = supabase
    .from("behaviour_events")
    .select("event_id, session_id, event_name")
    .in("event_name", ["add_to_cart", "remove_from_cart", "cart_updated"])
    .limit(10000);
  if (sinceIso) eventsQuery = eventsQuery.gte("occurred_at", sinceIso);
  const { data: cartEvents } = await eventsQuery;

  const seenEventIds = new Set<string>();
  const filteredCartEvents = (cartEvents ?? []).filter((e) => {
    if (!matchingSessionIds.has(e.session_id)) return false;
    if (e.event_id && seenEventIds.has(e.event_id)) return false;
    if (e.event_id) seenEventIds.add(e.event_id);
    return true;
  });
  const productsAdded = filteredCartEvents.filter((e) => e.event_name === "add_to_cart").length;
  const productsRemoved = filteredCartEvents.filter((e) => e.event_name === "remove_from_cart").length;
  const cartUpdates = filteredCartEvents.filter((e) => e.event_name === "cart_updated").length;

  let checkoutQuery = supabase
    .from("checkout_sessions")
    .select("*")
    .order("last_activity_at", { ascending: false })
    .limit(5000);
  if (sinceIso) checkoutQuery = checkoutQuery.gte("started_at", sinceIso);
  const { data: rawCheckouts } = await checkoutQuery;

  const checkouts = (rawCheckouts ?? []).filter((c) => matchingSessionIds.has(c.session_id));
  const checkoutStarted = checkouts.length;
  const deliveryCompleted = checkouts.filter((c) =>
    ["delivery_completed", "payment_step", "payment_attempted", "order_confirmed"].includes(
      c.checkout_step
    )
  ).length;
  const paymentStepReached = checkouts.filter((c) =>
    ["payment_step", "payment_attempted", "order_confirmed"].includes(c.checkout_step)
  ).length;
  const paymentAttempted = checkouts.filter((c) =>
    ["payment_attempted", "payment_failed", "completed"].includes(c.checkout_status)
  ).length;
  const paymentFailed = checkouts.filter((c) => c.checkout_status === "payment_failed").length;
  const ordersCompleted = checkouts.filter((c) => c.checkout_status === "completed").length;
  const abandonedCheckouts = checkouts.filter(
    (c) =>
      c.checkout_status === "abandoned" ||
      (c.checkout_status !== "completed" && c.last_activity_at < cutoffIso)
  );

  const checkoutAbandonmentRate =
    checkoutStarted > 0
      ? Number(((abandonedCheckouts.length / checkoutStarted) * 100).toFixed(2))
      : 0;

  const dropoffByStep = new Map<string, number>();
  for (const c of abandonedCheckouts) {
    dropoffByStep.set(c.checkout_step, (dropoffByStep.get(c.checkout_step) ?? 0) + 1);
  }

  // Enrich recentCarts with customer profile details
  const recentCartsRaw = carts.slice(0, 25);
  const recentVisitorIds = Array.from(new Set(recentCartsRaw.map((c) => c.visitor_id)));
  const { data: recentProfiles } = recentVisitorIds.length
    ? await supabase
        .from("visitor_profiles")
        .select("visitor_id, firebase_uid, customer_name, customer_email, customer_phone")
        .in("visitor_id", recentVisitorIds)
    : { data: [] };
  const profileMap = new Map((recentProfiles ?? []).map((p) => [p.visitor_id, p]));

  const recentCarts = recentCartsRaw.map((c) => {
    const prof = profileMap.get(c.visitor_id);
    return {
      ...c,
      customer_name: prof?.customer_name ?? null,
      customer_email: prof?.customer_email ?? null,
      customer_phone: prof?.customer_phone ?? null,
      firebase_uid: prof?.firebase_uid ?? c.customer_id ?? null,
    };
  });

  const topCartProducts = Array.from(cartProductMap.values())
    .sort((a, b) => b.cartCount - a.cartCount || b.totalValue - a.totalValue)
    .slice(0, 20);

  return NextResponse.json({
    abandonmentWindowMinutes,
    cartMetrics: {
      totalCarts,
      activeCarts,
      abandonedCarts,
      convertedCarts,
      cartAbandonmentRate,
      averageCartValue,
      productsAdded,
      productsRemoved,
      cartUpdates,
    },
    checkoutMetrics: {
      checkoutStarted,
      deliveryCompleted,
      paymentStepReached,
      paymentAttempted,
      paymentFailed,
      ordersCompleted,
      checkoutAbandonmentRate,
      dropoffSteps: Array.from(dropoffByStep.entries()).map(([step, count]) => ({ step, count })),
    },
    topCartProducts,
    recentCarts,
    recentCheckouts: checkouts.slice(0, 25),
  });
}
