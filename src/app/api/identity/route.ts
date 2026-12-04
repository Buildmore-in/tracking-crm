import { NextResponse } from "next/server";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { getFirebaseAdminAuth, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { corsPreflightResponse } from "@/lib/security/cors";
import {
  ensureSessionAndJourney,
  ensureVisitorProfile,
  guardIngestionRequest,
} from "@/lib/analytics/ingestion";
import { identityVerifyInputSchema } from "@/lib/validation/schemas";

export async function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  const guard = await guardIngestionRequest(request, 60);
  if (!guard.ok) return guard.response;

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Supabase service credentials are not configured" },
      { status: 503, headers: guard.corsHeaders }
    );
  }

  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Firebase Admin SDK is not configured" },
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

  const parsed = identityVerifyInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400, headers: guard.corsHeaders }
    );
  }

  const { visitor_id, session_id, firebase_id_token } = parsed.data;

  let decodedToken: { uid: string; name?: string; email?: string };
  try {
    decodedToken = await getFirebaseAdminAuth().verifyIdToken(firebase_id_token);
  } catch {
    return NextResponse.json(
      { error: "Invalid or expired Firebase ID token" },
      { status: 401, headers: guard.corsHeaders }
    );
  }

  await ensureVisitorProfile(visitor_id);
  await ensureSessionAndJourney({
    visitor_id,
    session_id,
    customer_id: decodedToken.uid,
    current_activity: "authenticated",
  });

  const supabase = createSupabaseAdminClient();
  const now = new Date().toISOString();

  // Link Firebase UID to visitor profile and stitch previous anonymous records for this visitor
  await supabase
    .from("visitor_profiles")
    .update({
      firebase_uid: decodedToken.uid,
      customer_name: decodedToken.name ?? null,
      customer_email: decodedToken.email ?? null,
      updated_at: now,
    })
    .eq("visitor_id", visitor_id);

  await Promise.all([
    supabase
      .from("visitor_sessions")
      .update({ customer_id: decodedToken.uid })
      .eq("visitor_id", visitor_id)
      .is("customer_id", null),
    supabase
      .from("behaviour_events")
      .update({ customer_id: decodedToken.uid })
      .eq("visitor_id", visitor_id)
      .is("customer_id", null),
    supabase
      .from("cart_snapshots")
      .update({ customer_id: decodedToken.uid })
      .eq("visitor_id", visitor_id)
      .is("customer_id", null),
    supabase
      .from("checkout_sessions")
      .update({ customer_id: decodedToken.uid })
      .eq("visitor_id", visitor_id)
      .is("customer_id", null),
    supabase
      .from("customer_journeys")
      .update({ customer_id: decodedToken.uid, updated_at: now })
      .eq("visitor_id", visitor_id)
      .is("customer_id", null),
  ]);

  return NextResponse.json(
    {
      ok: true,
      firebase_uid: decodedToken.uid,
      visitor_id,
      session_id,
    },
    { headers: guard.corsHeaders }
  );
}
