import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { DEFAULT_ABANDONMENT_WINDOW_MINUTES } from "@/lib/analytics";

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
    .select("session_id, device_type, source, customer_id");
  if (sinceIso) sessionsQuery = sessionsQuery.gte("started_at", sinceIso);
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

  let cartsQuery = supabase.from("cart_snapshots").select("*").order("updated_at", { ascending: false });
  if (sinceIso) cartsQuery = cartsQuery.gte("created_at", sinceIso);
  const { data: rawCarts } = await cartsQuery;

  const carts = (rawCarts ?? []).filter((c) => matchingSessionIds.has(c.session_id));

  let activeCarts = 0;
  let abandonedCarts = 0;
  let convertedCarts = 0;
  let totalCartValue = 0;

  for (const cart of carts) {
    totalCartValue += Number(cart.cart_value ?? 0);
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
    totalCarts > 0 ? Number(((abandonedCarts / totalCarts) * 100).toFixed(2)) : 0;
  const averageCartValue =
    totalCarts > 0 ? Number((totalCartValue / totalCarts).toFixed(2)) : 0;

  let eventsQuery = supabase
    .from("behaviour_events")
    .select("session_id, event_name")
    .in("event_name", ["add_to_cart", "remove_from_cart", "cart_updated"]);
  if (sinceIso) eventsQuery = eventsQuery.gte("occurred_at", sinceIso);
  const { data: cartEvents } = await eventsQuery;

  const filteredCartEvents = (cartEvents ?? []).filter((e) => matchingSessionIds.has(e.session_id));
  const productsAdded = filteredCartEvents.filter((e) => e.event_name === "add_to_cart").length;
  const productsRemoved = filteredCartEvents.filter((e) => e.event_name === "remove_from_cart").length;
  const cartUpdates = filteredCartEvents.filter((e) => e.event_name === "cart_updated").length;

  let checkoutQuery = supabase
    .from("checkout_sessions")
    .select("*")
    .order("last_activity_at", { ascending: false });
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
    recentCarts: carts.slice(0, 25),
    recentCheckouts: checkouts.slice(0, 25),
  });
}
