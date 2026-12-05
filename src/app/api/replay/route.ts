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
  const mode = searchParams.get("mode");
  const sessionId = searchParams.get("sessionId");
  const pageUrl = searchParams.get("pageUrl");
  const range = searchParams.get("range") ?? "30d";
  const device = searchParams.get("device") ?? "all";

  const supabase = createSupabaseAdminClient();

  // Session Replay timeline fetch
  if (sessionId && mode !== "interactions") {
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

  const days = range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : null;
  const sinceIso = days ? new Date(Date.now() - days * 86400 * 1000).toISOString() : null;

  let sessionsQuery = supabase
    .from("visitor_sessions")
    .select("session_id, visitor_id, current_page, device_type, started_at")
    .order("started_at", { ascending: false })
    .limit(200);
  if (sinceIso) sessionsQuery = sessionsQuery.gte("started_at", sinceIso);

  let clicksQuery = supabase
    .from("session_replay_events")
    .select(
      "visitor_id, session_id, page_url, event_type, x, y, viewport_width, viewport_height, target_selector, occurred_at"
    )
    .eq("event_type", "click")
    .order("occurred_at", { ascending: false })
    .limit(2000);
  if (sinceIso) clicksQuery = clicksQuery.gte("occurred_at", sinceIso);

  let pageViewsQuery = supabase
    .from("behaviour_events")
    .select("page_url")
    .eq("event_name", "page_view")
    .not("page_url", "is", null)
    .limit(1000);
  if (sinceIso) pageViewsQuery = pageViewsQuery.gte("occurred_at", sinceIso);

  const [{ data: sessionsData }, { data: clicksData }, { data: pageViewsData }] =
    await Promise.all([sessionsQuery, clicksQuery, pageViewsQuery]);

  const allSessions = sessionsData ?? [];
  const allowedSessionIds = new Set(
    allSessions
      .filter((s) => {
        if (device !== "all" && s.device_type !== device) return false;
        if (sessionId && s.session_id !== sessionId) return false;
        return true;
      })
      .map((s) => s.session_id)
  );

  const trackedPages = Array.from(
    new Set([
      ...(pageViewsData ?? []).map((p) => p.page_url).filter((u): u is string => Boolean(u)),
      ...(clicksData ?? []).map((c) => c.page_url).filter(Boolean),
    ])
  ).sort();

  const allFilteredClicks = (clicksData ?? []).filter((c) =>
    allowedSessionIds.has(c.session_id)
  );

  const pageClicks = pageUrl
    ? allFilteredClicks.filter((c) => c.page_url === pageUrl)
    : allFilteredClicks;

  const uniqueVisitors = new Set(pageClicks.map((c) => c.visitor_id)).size;
  const uniqueSessions = new Set(pageClicks.map((c) => c.session_id)).size;

  const elementCounts = new Map<string, number>();
  for (const c of pageClicks) {
    const sel = c.target_selector || "unknown";
    elementCounts.set(sel, (elementCounts.get(sel) ?? 0) + 1);
  }
  const topElementEntry = Array.from(elementCounts.entries()).sort((a, b) => b[1] - a[1])[0];

  const pageCounts = new Map<string, number>();
  for (const c of allFilteredClicks) {
    pageCounts.set(c.page_url, (pageCounts.get(c.page_url) ?? 0) + 1);
  }
  const topPageEntry = Array.from(pageCounts.entries()).sort((a, b) => b[1] - a[1])[0];

  const elementBreakdown = Array.from(elementCounts.entries())
    .map(([selector, count]) => ({ selector, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 15);

  return NextResponse.json({
    pages: trackedPages,
    sessions: allSessions.slice(0, 50),
    clickEvents: pageClicks,
    elementBreakdown,
    interactionSummary: {
      totalClicks: pageClicks.length,
      uniqueVisitors,
      mostClickedElement: topElementEntry ? `${topElementEntry[0]} (${topElementEntry[1]})` : "—",
      mostClickedPage: topPageEntry ? `${topPageEntry[0]} (${topPageEntry[1]})` : "—",
      totalSessions: uniqueSessions,
    },
  });
}
