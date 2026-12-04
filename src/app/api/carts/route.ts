import { NextResponse } from "next/server";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { corsPreflightResponse } from "@/lib/security/cors";
import {
  ensureSessionAndJourney,
  ensureVisitorProfile,
  guardIngestionRequest,
} from "@/lib/analytics/ingestion";
import { cartSnapshotInputSchema } from "@/lib/validation/schemas";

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

  const parsed = cartSnapshotInputSchema.safeParse(body);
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
    current_activity: data.item_count > 0 ? "cart_updated" : "cart_cleared",
  });

  const supabase = createSupabaseAdminClient();
  const now = new Date().toISOString();

  const { error } = await supabase.from("cart_snapshots").upsert(
    {
      visitor_id: data.visitor_id,
      session_id: data.session_id,
      customer_id: profile.firebase_uid,
      cart_id: data.cart_id,
      items: data.items,
      item_count: data.item_count,
      cart_value: data.cart_value,
      currency: data.currency,
      status: data.item_count === 0 ? "cleared" : data.status,
      updated_at: now,
    },
    { onConflict: "cart_id" }
  );

  if (error) {
    return NextResponse.json(
      { error: "Failed to save cart snapshot", message: error.message },
      { status: 500, headers: guard.corsHeaders }
    );
  }

  if (data.item_count > 0) {
    await supabase
      .from("customer_journeys")
      .update({ journey_status: "cart_active", updated_at: now })
      .eq("session_id", data.session_id)
      .in("journey_status", ["browsing", "abandoned"]);
  }

  return NextResponse.json({ ok: true, cart_id: data.cart_id }, { headers: guard.corsHeaders });
}
