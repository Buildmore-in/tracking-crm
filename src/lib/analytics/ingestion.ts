import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { buildCorsHeaders, isOriginAllowed } from "@/lib/security/cors";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

export interface IngestionGuardResult {
  ok: true;
  corsHeaders: Record<string, string>;
}

export interface IngestionGuardFailure {
  ok: false;
  response: NextResponse;
}

export async function guardIngestionRequest(
  request: Request,
  limit = 180
): Promise<IngestionGuardResult | IngestionGuardFailure> {
  const origin = request.headers.get("origin");
  const corsHeaders = buildCorsHeaders(origin);

  if (origin && !isOriginAllowed(origin)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Origin not allowed" }, { status: 403, headers: corsHeaders }),
    };
  }

  const ip = getClientIp(request);
  const rate = checkRateLimit(`ingest:${ip}`, limit, 60_000);
  if (!rate.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Rate limit exceeded" },
        {
          status: 429,
          headers: {
            ...corsHeaders,
            "X-RateLimit-Remaining": "0",
            "Retry-After": String(Math.ceil((rate.resetAt - Date.now()) / 1000)),
          },
        }
      ),
    };
  }

  return {
    ok: true,
    corsHeaders: {
      ...corsHeaders,
      "X-RateLimit-Remaining": String(rate.remaining),
    },
  };
}

export async function ensureVisitorProfile(
  visitorId: string,
  consentStatus: "granted" | "denied" | "pending" = "granted"
): Promise<{ firebase_uid: string | null }> {
  const supabase = createSupabaseAdminClient();
  const now = new Date().toISOString();

  const { data: existing } = await supabase
    .from("visitor_profiles")
    .select("visitor_id, firebase_uid")
    .eq("visitor_id", visitorId)
    .maybeSingle();

  if (existing) {
    await supabase
      .from("visitor_profiles")
      .update({ last_seen_at: now, consent_status: consentStatus, updated_at: now })
      .eq("visitor_id", visitorId);
    return { firebase_uid: existing.firebase_uid ?? null };
  }

  await supabase.from("visitor_profiles").insert({
    visitor_id: visitorId,
    first_seen_at: now,
    last_seen_at: now,
    total_sessions: 0,
    total_orders: 0,
    total_revenue: 0,
    consent_status: consentStatus,
  });

  return { firebase_uid: null };
}

export async function ensureSessionAndJourney(params: {
  visitor_id: string;
  session_id: string;
  customer_id?: string | null;
  entry_page?: string;
  current_page?: string;
  current_activity?: string;
  referrer?: string;
  source?: string;
  medium?: string;
  campaign?: string;
  device_type?: string;
  browser?: string;
  operating_system?: string;
  consent_status?: "granted" | "denied" | "pending";
}): Promise<void> {
  const supabase = createSupabaseAdminClient();
  const now = new Date().toISOString();

  const { data: existingSession } = await supabase
    .from("visitor_sessions")
    .select("session_id, customer_id, entry_page")
    .eq("session_id", params.session_id)
    .maybeSingle();

  if (!existingSession) {
    await supabase.from("visitor_sessions").insert({
      visitor_id: params.visitor_id,
      session_id: params.session_id,
      customer_id: params.customer_id ?? null,
      started_at: now,
      last_activity_at: now,
      entry_page: params.entry_page ?? params.current_page ?? null,
      current_page: params.current_page ?? params.entry_page ?? null,
      current_activity: params.current_activity ?? "browsing",
      referrer: params.referrer ?? null,
      source: params.source ?? null,
      medium: params.medium ?? null,
      campaign: params.campaign ?? null,
      device_type: params.device_type ?? null,
      browser: params.browser ?? null,
      operating_system: params.operating_system ?? null,
      consent_status: params.consent_status ?? "granted",
    });

    const { data: profile } = await supabase
      .from("visitor_profiles")
      .select("total_sessions")
      .eq("visitor_id", params.visitor_id)
      .maybeSingle();

    await supabase
      .from("visitor_profiles")
      .update({
        total_sessions: (profile?.total_sessions ?? 0) + 1,
        last_seen_at: now,
        updated_at: now,
      })
      .eq("visitor_id", params.visitor_id);

    await supabase.from("customer_journeys").upsert(
      {
        visitor_id: params.visitor_id,
        session_id: params.session_id,
        customer_id: params.customer_id ?? null,
        journey_status: "browsing",
        entry_page: params.entry_page ?? params.current_page ?? null,
        exit_page: params.current_page ?? params.entry_page ?? null,
        total_events: 0,
        session_duration: 0,
        converted: false,
        revenue: 0,
        updated_at: now,
      },
      { onConflict: "session_id" }
    );
  } else {
    const updatePayload: Record<string, unknown> = {
      last_activity_at: now,
    };
    if (params.current_page) {
      updatePayload.current_page = params.current_page;
      updatePayload.exit_page = params.current_page;
    }
    if (params.current_activity) {
      updatePayload.current_activity = params.current_activity;
    }
    if (params.customer_id && !existingSession.customer_id) {
      updatePayload.customer_id = params.customer_id;
    }

    await supabase
      .from("visitor_sessions")
      .update(updatePayload)
      .eq("session_id", params.session_id);
  }
}
