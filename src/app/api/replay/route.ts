import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { corsPreflightResponse } from "@/lib/security/cors";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import {
  ensureSessionAndJourney,
  ensureVisitorProfile,
  guardIngestionRequest,
} from "@/lib/analytics/ingestion";
import { ingestReplayRequestSchema, sanitizeProperties } from "@/lib/validation/schemas";

export async function OPTIONS(request: Request) {
  return corsPreflightResponse(request);
}

export async function POST(request: Request) {
  const guard = await guardIngestionRequest(request, 180);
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

  const parsed = ingestReplayRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400, headers: guard.corsHeaders }
    );
  }

  const { visitor_id, session_id, events } = parsed.data;
  const profile = await ensureVisitorProfile(visitor_id);
  await ensureSessionAndJourney({
    visitor_id,
    session_id,
    customer_id: profile.firebase_uid,
  });

  const supabase = createSupabaseAdminClient();
  const now = new Date().toISOString();

  const rows = events.map((e) => ({
    visitor_id,
    session_id,
    event_type: e.event_type,
    page_url: e.page_url,
    x: e.x ?? null,
    y: e.y ?? null,
    viewport_width: e.viewport_width ?? null,
    viewport_height: e.viewport_height ?? null,
    scroll_depth: e.scroll_depth ?? null,
    target_selector: e.target_selector ?? null,
    payload: sanitizeProperties(e.payload),
    occurred_at: e.occurred_at ?? now,
  }));

  const { error } = await supabase.from("session_replay_events").insert(rows);
  if (error) {
    return NextResponse.json(
      { error: "Failed to persist replay events", message: error.message },
      { status: 500, headers: guard.corsHeaders }
    );
  }

  return NextResponse.json({ ok: true, count: rows.length }, { headers: guard.corsHeaders });
}

export async function GET(request: Request) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get("sessionId");
  const pageUrl = searchParams.get("pageUrl");

  const supabase = createSupabaseAdminClient();

  if (sessionId) {
    const { data, error } = await supabase
      .from("session_replay_events")
      .select("*")
      .eq("session_id", sessionId)
      .order("occurred_at", { ascending: true })
      .limit(1000);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ events: data ?? [] });
  }

  let heatmapQuery = supabase
    .from("session_replay_events")
    .select("page_url, event_type, x, y, viewport_width, viewport_height, scroll_depth")
    .in("event_type", ["click", "scroll"])
    .limit(2000);

  if (pageUrl) {
    heatmapQuery = heatmapQuery.eq("page_url", pageUrl);
  }

  const [{ data: heatmapEvents }, { data: recentSessions }] = await Promise.all([
    heatmapQuery,
    supabase
      .from("visitor_sessions")
      .select("session_id, visitor_id, current_page, started_at")
      .order("started_at", { ascending: false })
      .limit(30),
  ]);

  const pages = Array.from(new Set((heatmapEvents ?? []).map((e) => e.page_url)));

  return NextResponse.json({
    heatmapEvents: heatmapEvents ?? [],
    pages,
    sessions: recentSessions ?? [],
  });
}
