import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { orderSyncInputSchema } from "@/lib/validation/schemas";

function verifyWebhookSecret(request: Request): boolean {
  const configuredSecret = process.env.ORDER_SYNC_WEBHOOK_SECRET;
  if (!configuredSecret) return false;

  const headerSecret =
    request.headers.get("x-buildmore-webhook-secret") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";

  const expectedBuf = Buffer.from(configuredSecret);
  const actualBuf = Buffer.from(headerSecret);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function POST(request: Request) {
  if (!verifyWebhookSecret(request)) {
    return NextResponse.json({ error: "Unauthorized webhook signature" }, { status: 401 });
  }

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase service credentials are not configured" }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = orderSyncInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const supabase = createSupabaseAdminClient();
  const now = new Date().toISOString();

  // Deduplicate by external_order_id
  const { data: existingOrder } = await supabase
    .from("orders")
    .select("id, external_order_id")
    .eq("external_order_id", data.external_order_id)
    .maybeSingle();

  if (existingOrder) {
    return NextResponse.json({
      ok: true,
      deduplicated: true,
      external_order_id: data.external_order_id,
    });
  }

  const { error: insertError } = await supabase.from("orders").insert({
    external_order_id: data.external_order_id,
    customer_id: data.customer_id ?? null,
    visitor_id: data.visitor_id ?? null,
    session_id: data.session_id ?? null,
    order_value: data.order_value,
    currency: data.currency,
    payment_status: data.payment_status,
    order_status: data.order_status,
    products: data.products,
    confirmed_at: data.confirmed_at ?? now,
  });

  if (insertError) {
    return NextResponse.json(
      { error: "Failed to persist order", message: insertError.message },
      { status: 500 }
    );
  }

  // Record corresponding verified payment attempt idempotently
  const mappedPaymentStatus =
    data.payment_status === "paid" || data.payment_status === "captured"
      ? "successful"
      : data.payment_status === "failed"
        ? "failed"
        : data.payment_status === "refunded"
          ? "refunded"
          : "pending";

  await supabase.from("payment_attempts").upsert(
    {
      attempt_id: `ord_${data.external_order_id}`,
      external_order_id: data.external_order_id,
      provider: "buildmore_order_sync",
      payment_status: mappedPaymentStatus,
      order_lifecycle_status:
        mappedPaymentStatus === "successful" ? "payment_successful" : "order_created",
      amount: data.order_value,
      currency: data.currency,
      customer_id: data.customer_id ?? null,
      visitor_id: data.visitor_id ?? null,
      session_id: data.session_id ?? null,
      verified_at: data.confirmed_at ?? now,
    },
    { onConflict: "attempt_id", ignoreDuplicates: true }
  );

  if (data.session_id) {
    await supabase
      .from("customer_journeys")
      .update({
        journey_status: "purchased",
        converted: true,
        order_id: data.external_order_id,
        revenue: data.order_value,
        updated_at: now,
      })
      .eq("session_id", data.session_id);
  }

  if (data.cart_id) {
    await Promise.all([
      supabase
        .from("cart_snapshots")
        .update({ status: "converted", updated_at: now })
        .eq("cart_id", data.cart_id),
      supabase
        .from("checkout_sessions")
        .update({
          checkout_status: "completed",
          checkout_step: "order_confirmed",
          completed_at: data.confirmed_at ?? now,
          last_activity_at: now,
          order_id: data.external_order_id,
        })
        .eq("cart_id", data.cart_id),
    ]);
  }

  if (data.visitor_id) {
    const { data: profile } = await supabase
      .from("visitor_profiles")
      .select("total_orders, total_revenue")
      .eq("visitor_id", data.visitor_id)
      .maybeSingle();

    if (profile) {
      await supabase
        .from("visitor_profiles")
        .update({
          total_orders: (profile.total_orders ?? 0) + 1,
          total_revenue: Number(profile.total_revenue ?? 0) + data.order_value,
          updated_at: now,
        })
        .eq("visitor_id", data.visitor_id);
    }
  }

  return NextResponse.json({
    ok: true,
    deduplicated: false,
    external_order_id: data.external_order_id,
  });
}
