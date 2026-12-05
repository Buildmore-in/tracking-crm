import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { paymentSyncInputSchema } from "@/lib/validation/schemas";

function timingSafeMatch(expected: string, actual: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(actual);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyPaymentWebhook(request: Request, rawBody: string): boolean {
  const webhookSecret = process.env.ORDER_SYNC_WEBHOOK_SECRET;
  const headerSecret =
    request.headers.get("x-buildmore-webhook-secret") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";

  if (webhookSecret && headerSecret && timingSafeMatch(webhookSecret, headerSecret)) {
    return true;
  }

  const razorpaySecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const razorpaySignature = request.headers.get("x-razorpay-signature") ?? "";
  if (razorpaySecret && razorpaySignature) {
    const expectedHmac = crypto
      .createHmac("sha256", razorpaySecret)
      .update(rawBody)
      .digest("hex");
    return timingSafeMatch(expectedHmac, razorpaySignature);
  }

  return false;
}

export async function POST(request: Request) {
  let rawBody = "";
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!verifyPaymentWebhook(request, rawBody)) {
    return NextResponse.json({ error: "Unauthorized webhook signature" }, { status: 401 });
  }

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Supabase service credentials are not configured" },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = paymentSyncInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const supabase = createSupabaseAdminClient();
  const now = new Date().toISOString();

  const { data: existing } = await supabase
    .from("payment_attempts")
    .select("attempt_id, payment_status, refunded_amount")
    .eq("attempt_id", data.attempt_id)
    .maybeSingle();

  if (
    existing &&
    existing.payment_status === data.payment_status &&
    Number(existing.refunded_amount ?? 0) === Number(data.refunded_amount ?? 0)
  ) {
    return NextResponse.json({
      ok: true,
      deduplicated: true,
      attempt_id: data.attempt_id,
    });
  }

  const derivedLifecycle =
    data.order_lifecycle_status ??
    (data.payment_status === "successful"
      ? "payment_successful"
      : data.payment_status === "cancelled"
        ? "cancelled"
        : "payment_initiated");

  const { error: upsertError } = await supabase.from("payment_attempts").upsert(
    {
      attempt_id: data.attempt_id,
      external_order_id: data.external_order_id,
      transaction_id: data.transaction_id ?? null,
      provider: data.provider,
      payment_status: data.payment_status,
      order_lifecycle_status: derivedLifecycle,
      payment_method: data.payment_method ?? null,
      amount: data.amount,
      refunded_amount: data.refunded_amount ?? 0,
      currency: data.currency,
      customer_id: data.customer_id ?? null,
      visitor_id: data.visitor_id ?? null,
      session_id: data.session_id ?? null,
      failure_reason: data.failure_reason ?? null,
      verified_at: data.verified_at ?? now,
    },
    { onConflict: "attempt_id" }
  );

  if (upsertError) {
    return NextResponse.json(
      { error: "Failed to persist payment attempt", message: upsertError.message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    deduplicated: false,
    attempt_id: data.attempt_id,
    payment_status: data.payment_status,
  });
}
