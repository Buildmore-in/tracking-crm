import { NextResponse } from "next/server";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { corsPreflightResponse } from "@/lib/security/cors";
import {
  ensureSessionAndJourney,
  ensureVisitorProfile,
  guardIngestionRequest,
} from "@/lib/analytics/ingestion";
import { sessionInputSchema } from "@/lib/validation/schemas";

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

  const parsed = sessionInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400, headers: guard.corsHeaders }
    );
  }

  const data = parsed.data;
  const profile = await ensureVisitorProfile(data.visitor_id, data.consent_status);
  await ensureSessionAndJourney({
    ...data,
    customer_id: profile.firebase_uid,
  });

  return NextResponse.json({ ok: true, session_id: data.session_id }, { headers: guard.corsHeaders });
}

export async function PATCH(request: Request) {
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

  const parsed = sessionInputSchema.partial().required({ session_id: true }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400, headers: guard.corsHeaders }
    );
  }

  const data = parsed.data;
  const supabase = createSupabaseAdminClient();
  const now = new Date().toISOString();

  const updateFields: Record<string, unknown> = {
    last_activity_at: data.last_activity_at ?? now,
  };
  if (data.exit_page) updateFields.exit_page = data.exit_page;
  if (data.current_page) updateFields.current_page = data.current_page;
  if (data.current_activity) updateFields.current_activity = data.current_activity;
  if (data.ended_at) updateFields.ended_at = data.ended_at;
  if (data.consent_status) updateFields.consent_status = data.consent_status;

  const { error } = await supabase
    .from("visitor_sessions")
    .update(updateFields)
    .eq("session_id", data.session_id);

  if (error) {
    return NextResponse.json(
      { error: "Failed to update session", message: error.message },
      { status: 500, headers: guard.corsHeaders }
    );
  }

  return NextResponse.json({ ok: true, session_id: data.session_id }, { headers: guard.corsHeaders });
}
