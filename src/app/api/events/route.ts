import { NextResponse } from "next/server";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { corsPreflightResponse } from "@/lib/security/cors";
import {
  ensureSessionAndJourney,
  ensureVisitorProfile,
  guardIngestionRequest,
} from "@/lib/analytics/ingestion";
import { sanitizeProperties, ingestEventsRequestSchema } from "@/lib/validation/schemas";
import {
  calculateSessionDurationSeconds,
  MAX_SESSION_DURATION_SECONDS,
  sanitizeEventTimestamp,
} from "@/lib/analytics/duration";

export async function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  const guard = await guardIngestionRequest(request, 240);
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

  const parsed = ingestEventsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400, headers: guard.corsHeaders }
    );
  }

  const { events, session } = parsed.data;
  const supabase = createSupabaseAdminClient();
  const now = new Date().toISOString();

  // Normalize client timestamps and sort events chronologically
  const orderedEvents = events
    .map((evt) => ({
      ...evt,
      occurred_at: sanitizeEventTimestamp(evt.occurred_at, now),
    }))
    .sort((a, b) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime());

  // Ensure visitor profile and session exist for each distinct visitor/session in the batch
  const seenSessions = new Set<string>();
  const visitorCustomerMap = new Map<string, string | null>();

  for (const evt of orderedEvents) {
    if (!visitorCustomerMap.has(evt.visitor_id)) {
      const profile = await ensureVisitorProfile(
        evt.visitor_id,
        session?.consent_status ?? "granted",
        evt.occurred_at ?? now
      );
      visitorCustomerMap.set(evt.visitor_id, profile.firebase_uid);
    }

    const sessionKey = `${evt.visitor_id}:${evt.session_id}`;
    if (!seenSessions.has(sessionKey)) {
      seenSessions.add(sessionKey);
      const sessEvents = orderedEvents.filter((e) => e.session_id === evt.session_id);
      const firstSessEvt = sessEvents[0] ?? evt;
      const lastSessEvt = sessEvents[sessEvents.length - 1] ?? evt;

      await ensureSessionAndJourney({
        visitor_id: evt.visitor_id,
        session_id: evt.session_id,
        customer_id: visitorCustomerMap.get(evt.visitor_id) ?? null,
        entry_page: session?.entry_page ?? firstSessEvt.page_url,
        current_page: lastSessEvt.page_url,
        current_activity: lastSessEvt.event_name,
        referrer: session?.referrer,
        source: session?.source,
        medium: session?.medium,
        campaign: session?.campaign,
        device_type: session?.device_type,
        browser: session?.browser,
        operating_system: session?.operating_system,
        consent_status: session?.consent_status ?? "granted",
        started_at: firstSessEvt.occurred_at ?? now,
        last_activity_at: lastSessEvt.occurred_at ?? now,
      });
    }
  }

  const rows = orderedEvents.map((evt) => ({
    event_id: evt.event_id,
    visitor_id: evt.visitor_id,
    session_id: evt.session_id,
    customer_id: visitorCustomerMap.get(evt.visitor_id) ?? null,
    event_name: evt.event_name,
    page_url: evt.page_url ?? null,
    page_title: evt.page_title ?? null,
    previous_page: evt.previous_page ?? null,
    product_id: evt.product_id ?? null,
    product_name: evt.product_name ?? null,
    category: evt.category ?? null,
    brand: evt.brand ?? null,
    quantity: evt.quantity ?? null,
    value: evt.value ?? null,
    currency: evt.currency ?? "INR",
    event_properties: sanitizeProperties(evt.event_properties),
    occurred_at: evt.occurred_at ?? now,
    received_at: now,
  }));

  const { data: inserted, error } = await supabase
    .from("behaviour_events")
    .upsert(rows, { onConflict: "event_id", ignoreDuplicates: true })
    .select("event_id, session_id");

  if (error) {
    return NextResponse.json(
      { error: "Failed to persist events", message: error.message },
      { status: 500, headers: guard.corsHeaders }
    );
  }

  // Update journey event counts and session exit/current page
  const insertedCountBySession = new Map<string, number>();
  for (const row of inserted ?? []) {
    insertedCountBySession.set(
      row.session_id,
      (insertedCountBySession.get(row.session_id) ?? 0) + 1
    );
  }

  for (const [sessionId, count] of insertedCountBySession.entries()) {
    const sessionEvents = orderedEvents.filter((e) => e.session_id === sessionId);
    const lastEvt = sessionEvents[sessionEvents.length - 1];
    const endedEvt = [...sessionEvents].reverse().find((e) => e.event_name === "session_ended");
    const [{ data: journey }, { data: sessRow }] = await Promise.all([
      supabase
        .from("customer_journeys")
        .select("total_events, session_duration, created_at")
        .eq("session_id", sessionId)
        .maybeSingle(),
      supabase
        .from("visitor_sessions")
        .select("started_at, last_activity_at")
        .eq("session_id", sessionId)
        .maybeSingle(),
    ]);

    const computedDuration =
      calculateSessionDurationSeconds({
        startedAt: sessRow?.started_at ?? journey?.created_at,
        lastActivityAt: sessRow?.last_activity_at ?? now,
        endedAt: endedEvt?.occurred_at ?? null,
      }) ?? 0;
    const existingDuration =
      typeof journey?.session_duration === "number" &&
      journey.session_duration >= 0 &&
      journey.session_duration <= MAX_SESSION_DURATION_SECONDS
        ? journey.session_duration
        : 0;
    const durationSec = Math.max(existingDuration, computedDuration);

    await supabase
      .from("customer_journeys")
      .update({
        total_events: (journey?.total_events ?? 0) + count,
        exit_page: lastEvt?.page_url ?? undefined,
        session_duration: durationSec,
        updated_at: now,
      })
      .eq("session_id", sessionId);

    if (endedEvt) {
      await supabase
        .from("visitor_sessions")
        .update({ ended_at: endedEvt.occurred_at ?? now })
        .eq("session_id", sessionId)
        .is("ended_at", null);
    }
  }

  return NextResponse.json(
    {
      accepted: events.length,
      inserted: inserted?.length ?? 0,
      deduplicated: events.length - (inserted?.length ?? 0),
    },
    { status: 200, headers: guard.corsHeaders }
  );
}
