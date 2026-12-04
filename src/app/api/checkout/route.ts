import { NextResponse } from "next/server";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { corsPreflightResponse } from "@/lib/security/cors";
import {
  ensureSessionAndJourney,
  ensureVisitorProfile,
  guardIngestionRequest,
} from "@/lib/analytics/ingestion";
import { checkoutUpdateInputSchema } from "@/lib/validation/schemas";

export async function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  const guard = await guardIngestionRequest(request, 120);
  if (!guard.ok) return guard.response;

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Supabase service credentials are not configured" },
      { status: 503, headers: guard.corsHeaders }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload" },
      { status: 400, headers: guard.corsHeaders }
    );
  }

  const parsed = checkoutUpdateInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400, headers: guard.corsHeaders }
    );
  }

  const data = parsed.data;
  const profile = await ensureVisitorProfile(data.visitor_id);
  await ensureSessionAndJourney({
    visitor_id: data.visitor_id,
    session_id: data.session_id,
    customer_id: profile.firebase_uid,
    current_activity: `checkout:${data.checkout_step}`,
  });

  const supabase = createSupabaseAdminClient();
  const now = new Date().toISOString();

  // Browser checkout events never mark an order as confirmed/purchased on their own;
  // only verified backend order synchronization (/api/orders/sync) sets completed/purchased.
  const safeStatus =
    data.checkout_status === "completed" ? "payment_attempted" : data.checkout_status;

  const { error } = await supabase.from("checkout_sessions").upsert(
    {
      visitor_id: data.visitor_id,
      session_id: data.session_id,
      customer_id: profile.firebase_uid,
      cart_id: data.cart_id,
      checkout_step: data.checkout_step,
      checkout_status: safeStatus,
      cart_value: data.cart_value,
      last_activity_at: now,
      order_id: data.order_id ?? null,
    },
    { onConflict: "cart_id" }
  );

  if (error) {
    return NextResponse.json(
      { error: "Failed to update checkout session", message: error.message },
      { status: 500, headers: guard.corsHeaders }
    );
  }

  await supabase
    .from("customer_journeys")
    .update({ journey_status: "checkout_started", updated_at: now })
    .eq("session_id", data.session_id)
    .neq("journey_status", "purchased");

  return NextResponse.json({ ok: true, cart_id: data.cart_id }, { headers: guard.corsHeaders });
}
