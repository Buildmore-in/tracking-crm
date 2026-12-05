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

  let decodedToken: {
    uid: string;
    name?: string;
    email?: string;
    phone_number?: string;
  };
  try {
    decodedToken = await getFirebaseAdminAuth().verifyIdToken(firebase_id_token);
  } catch {
    return NextResponse.json(
      { error: "Invalid or expired Firebase ID token" },
      { status: 401, headers: guard.corsHeaders }
    );
  }

  // Fetch authoritative Firebase user record for displayName, email, and phoneNumber
  let firebaseName: string | null = decodedToken.name ?? null;
  let firebaseEmail: string | null = decodedToken.email ?? null;
  let firebasePhone: string | null = decodedToken.phone_number ?? null;

  try {
    const userRecord = await getFirebaseAdminAuth().getUser(decodedToken.uid);
    firebaseName =
      userRecord.displayName ||
      userRecord.providerData?.find((p) => p.displayName)?.displayName ||
      firebaseName;
    firebaseEmail =
      userRecord.email ||
      userRecord.providerData?.find((p) => p.email)?.email ||
      firebaseEmail;
    firebasePhone =
      userRecord.phoneNumber ||
      userRecord.providerData?.find((p) => p.phoneNumber)?.phoneNumber ||
      firebasePhone;
  } catch {
    // Fallback to decoded ID token claims if getUser fails
  }

  const supabase = createSupabaseAdminClient();
  const now = new Date().toISOString();

  // Check if this Firebase UID already has a canonical visitor_profiles record
  const { data: existingByUid } = await supabase
    .from("visitor_profiles")
    .select("visitor_id, customer_name, customer_email, customer_phone")
    .eq("firebase_uid", decodedToken.uid)
    .maybeSingle();

  const canonicalVisitorId = existingByUid?.visitor_id ?? visitor_id;

  if (existingByUid && existingByUid.visitor_id !== visitor_id) {
    // Returning customer on a new visitor_id: stitch all anonymous records from visitor_id -> canonicalVisitorId
    await ensureSessionAndJourney({
      visitor_id: canonicalVisitorId,
      session_id,
      customer_id: decodedToken.uid,
      current_activity: "authenticated",
    });

    await supabase
      .from("visitor_profiles")
      .update({
        customer_name: firebaseName ?? existingByUid.customer_name ?? null,
        customer_email: firebaseEmail ?? existingByUid.customer_email ?? null,
        customer_phone: firebasePhone ?? existingByUid.customer_phone ?? null,
        last_seen_at: now,
        updated_at: now,
      })
      .eq("visitor_id", canonicalVisitorId);

    await Promise.all([
      supabase
        .from("visitor_sessions")
        .update({ visitor_id: canonicalVisitorId, customer_id: decodedToken.uid })
        .eq("visitor_id", visitor_id),
      supabase
        .from("behaviour_events")
        .update({ visitor_id: canonicalVisitorId, customer_id: decodedToken.uid })
        .eq("visitor_id", visitor_id),
      supabase
        .from("cart_snapshots")
        .update({ visitor_id: canonicalVisitorId, customer_id: decodedToken.uid })
        .eq("visitor_id", visitor_id),
      supabase
        .from("checkout_sessions")
        .update({ visitor_id: canonicalVisitorId, customer_id: decodedToken.uid })
        .eq("visitor_id", visitor_id),
      supabase
        .from("customer_journeys")
        .update({ visitor_id: canonicalVisitorId, customer_id: decodedToken.uid, updated_at: now })
        .eq("visitor_id", visitor_id),
      supabase
        .from("orders")
        .update({ visitor_id: canonicalVisitorId, customer_id: decodedToken.uid })
        .eq("visitor_id", visitor_id),
      supabase
        .from("payment_attempts")
        .update({ visitor_id: canonicalVisitorId, customer_id: decodedToken.uid })
        .eq("visitor_id", visitor_id),
    ]);

    // Remove temporary anonymous profile row if it was created earlier
    await supabase
      .from("visitor_profiles")
      .delete()
      .eq("visitor_id", visitor_id)
      .is("firebase_uid", null);
  } else {
    await ensureVisitorProfile(visitor_id);
    await ensureSessionAndJourney({
      visitor_id,
      session_id,
      customer_id: decodedToken.uid,
      current_activity: "authenticated",
    });

    const { data: currentProfile } = await supabase
      .from("visitor_profiles")
      .select("customer_name, customer_email, customer_phone")
      .eq("visitor_id", visitor_id)
      .maybeSingle();

    await supabase
      .from("visitor_profiles")
      .update({
        firebase_uid: decodedToken.uid,
        customer_name: firebaseName ?? currentProfile?.customer_name ?? null,
        customer_email: firebaseEmail ?? currentProfile?.customer_email ?? null,
        customer_phone: firebasePhone ?? currentProfile?.customer_phone ?? null,
        last_seen_at: now,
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
      supabase
        .from("orders")
        .update({ customer_id: decodedToken.uid })
        .eq("visitor_id", visitor_id)
        .is("customer_id", null),
      supabase
        .from("payment_attempts")
        .update({ customer_id: decodedToken.uid })
        .eq("visitor_id", visitor_id)
        .is("customer_id", null),
    ]);
  }

  // Record an idempotent authenticated login event per session
  await supabase.from("behaviour_events").upsert(
    {
      event_id: `evt_auth_${session_id}`,
      visitor_id: canonicalVisitorId,
      session_id,
      customer_id: decodedToken.uid,
      event_name: "authenticated",
      occurred_at: now,
      received_at: now,
    },
    { onConflict: "event_id", ignoreDuplicates: true }
  );

  return NextResponse.json(
    {
      ok: true,
      firebase_uid: decodedToken.uid,
      visitor_id: canonicalVisitorId,
      session_id,
      customer_name: firebaseName ?? existingByUid?.customer_name ?? null,
      customer_email: firebaseEmail ?? existingByUid?.customer_email ?? null,
      customer_phone: firebasePhone ?? existingByUid?.customer_phone ?? null,
    },
    { headers: guard.corsHeaders }
  );
}
