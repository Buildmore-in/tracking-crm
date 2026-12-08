import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";
import { DEFAULT_ABANDONMENT_WINDOW_MINUTES } from "@/lib/analytics";
import { MAX_SESSION_DURATION_SECONDS } from "@/lib/analytics/duration";
import {
  matchesJourneyType,
  matchesPageFilter,
  matchesSearchQuery,
  normalizePathOnly,
  resolveDateWindow,
} from "@/lib/analytics/journey-filters";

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
  const supabase = createSupabaseAdminClient();

  if (sessionId) {
    const [{ data: journey }, { data: events }, { data: session }] = await Promise.all([
      supabase.from("customer_journeys").select("*").eq("session_id", sessionId).maybeSingle(),
      supabase
        .from("behaviour_events")
        .select("*")
        .eq("session_id", sessionId)
        .order("occurred_at", { ascending: true }),
      supabase.from("visitor_sessions").select("*").eq("session_id", sessionId).maybeSingle(),
    ]);

    const visitorId = journey?.visitor_id ?? session?.visitor_id ?? null;
    const { data: profile } = visitorId
      ? await supabase
          .from("visitor_profiles")
          .select("visitor_id, firebase_uid, customer_name, customer_email, customer_phone")
          .eq("visitor_id", visitorId)
          .maybeSingle()
      : { data: null };

    const orderedEvents = events ?? [];
    const enrichedEvents = orderedEvents.map((evt, idx) => {
      let nextPage: string | null = null;
      for (let j = idx + 1; j < orderedEvents.length; j++) {
        if (orderedEvents[j].page_url && orderedEvents[j].page_url !== evt.page_url) {
          nextPage = orderedEvents[j].page_url;
          break;
        }
      }
      const nextEvt = orderedEvents[idx + 1];
      const timeSpentSeconds = nextEvt
        ? Math.max(
            0,
            Math.round(
              (new Date(nextEvt.occurred_at).getTime() - new Date(evt.occurred_at).getTime()) / 1000
            )
          )
        : null;

      return {
        ...evt,
        next_page: nextPage,
        time_spent_seconds: timeSpentSeconds,
      };
    });

    return NextResponse.json({
      journey,
      session,
      profile,
      events: enrichedEvents,
    });
  }

  const q = (searchParams.get("q") ?? "").trim();
  const dateRange = searchParams.get("dateRange") ?? "all";
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");
  const journeyType = searchParams.get("journeyType") ?? "all";
  const pageFilterRaw = searchParams.get("pageFilter") ?? "all";
  const pageFilters = pageFilterRaw
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const page = Math.max(1, Number(searchParams.get("page") ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") ?? 25) || 25));

  const { startIso, endIso } = resolveDateWindow({ dateRange, startDate, endDate });

  const { data: settingsRow } = await supabase
    .from("crm_settings")
    .select("cart_abandonment_window_minutes")
    .eq("id", "default")
    .maybeSingle();

  const abandonmentWindowMinutes =
    settingsRow?.cart_abandonment_window_minutes ?? DEFAULT_ABANDONMENT_WINDOW_MINUTES;
  const abandonmentCutoffIso = new Date(
    Date.now() - abandonmentWindowMinutes * 60 * 1000
  ).toISOString();

  // If search query is present, find matching visitor_ids from visitor_profiles first
  let matchingProfileVisitorIds: string[] = [];
  if (q) {
    const safeQ = q.replace(/[,%()]/g, "");
    if (safeQ) {
      const { data: matchedProfiles } = await supabase
        .from("visitor_profiles")
        .select("visitor_id")
        .or(
          `visitor_id.ilike.%${safeQ}%,customer_name.ilike.%${safeQ}%,customer_email.ilike.%${safeQ}%,customer_phone.ilike.%${safeQ}%,firebase_uid.ilike.%${safeQ}%`
        )
        .limit(200);
      matchingProfileVisitorIds = (matchedProfiles ?? []).map((p) => p.visitor_id);
    }
  }

  let journeysQuery = supabase
    .from("customer_journeys")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(500);

  if (startIso) journeysQuery = journeysQuery.gte("created_at", startIso);
  if (endIso) journeysQuery = journeysQuery.lte("created_at", endIso);

  if (q) {
    const safeQ = q.replace(/[,%()]/g, "");
    const orParts = [
      `visitor_id.ilike.%${safeQ}%`,
      `session_id.ilike.%${safeQ}%`,
      `customer_id.ilike.%${safeQ}%`,
    ];
    if (matchingProfileVisitorIds.length > 0) {
      orParts.push(`visitor_id.in.(${matchingProfileVisitorIds.join(",")})`);
    }
    journeysQuery = journeysQuery.or(orParts.join(","));
  }

  const { data: rawJourneys, error: journeysError } = await journeysQuery;
  if (journeysError) {
    return NextResponse.json({ error: journeysError.message }, { status: 500 });
  }

  // Deduplicate by session_id
  const uniqueMap = new Map<string, (typeof rawJourneys)[number]>();
  for (const j of rawJourneys ?? []) {
    if (!uniqueMap.has(j.session_id)) {
      uniqueMap.set(j.session_id, j);
    }
  }
  const candidateJourneys = Array.from(uniqueMap.values());

  const visitorIds = Array.from(new Set(candidateJourneys.map((j) => j.visitor_id)));
  const sessionIds = candidateJourneys.map((j) => j.session_id);

  const [{ data: profiles }, { data: eventsForSessions }, { data: checkouts }] = await Promise.all([
    visitorIds.length
      ? supabase
          .from("visitor_profiles")
          .select("visitor_id, firebase_uid, customer_name, customer_email, customer_phone")
          .in("visitor_id", visitorIds)
      : Promise.resolve({ data: [] }),
    sessionIds.length
      ? supabase
          .from("behaviour_events")
          .select("session_id, event_name, page_url")
          .in("session_id", sessionIds)
          .limit(5000)
      : Promise.resolve({ data: [] }),
    sessionIds.length
      ? supabase
          .from("checkout_sessions")
          .select("session_id, checkout_status, last_activity_at")
          .in("session_id", sessionIds)
      : Promise.resolve({ data: [] }),
  ]);

  const profileMap = new Map((profiles ?? []).map((p) => [p.visitor_id, p]));
  const checkoutMap = new Map((checkouts ?? []).map((c) => [c.session_id, c]));

  const eventNamesBySession = new Map<string, Set<string>>();
  const pagesBySession = new Map<string, string[]>();
  const allVisitedPaths = new Set<string>();

  for (const evt of eventsForSessions ?? []) {
    const names = eventNamesBySession.get(evt.session_id) ?? new Set<string>();
    names.add(evt.event_name);
    eventNamesBySession.set(evt.session_id, names);

    if (evt.page_url) {
      const pages = pagesBySession.get(evt.session_id) ?? [];
      pages.push(evt.page_url);
      pagesBySession.set(evt.session_id, pages);
      allVisitedPaths.add(normalizePathOnly(evt.page_url));
    }
  }

  const enrichedAll = candidateJourneys.map((j) => {
    const p = profileMap.get(j.visitor_id);
    const checkout = checkoutMap.get(j.session_id);
    const eventNames = eventNamesBySession.get(j.session_id) ?? new Set<string>();
    const visitedPages = Array.from(
      new Set([
        ...(j.entry_page ? [j.entry_page] : []),
        ...(j.exit_page ? [j.exit_page] : []),
        ...(pagesBySession.get(j.session_id) ?? []),
      ])
    );

    return {
      ...j,
      customer_name: p?.customer_name ?? null,
      customer_email: p?.customer_email ?? null,
      customer_phone: p?.customer_phone ?? null,
      firebase_uid: p?.firebase_uid ?? j.customer_id,
      visited_pages: visitedPages,
      event_names: Array.from(eventNames),
      checkout_status: checkout?.checkout_status ?? null,
      checkout_last_activity_at: checkout?.last_activity_at ?? null,
    };
  });

  // Apply combined AND filters (Search + Date Window already applied + Journey Type + In-Page)
  const filtered = enrichedAll.filter((j) => {
    if (!matchesSearchQuery(j, q)) return false;

    const okType = matchesJourneyType(
      {
        journey_status: j.journey_status,
        converted: j.converted,
        customer_id: j.customer_id,
        firebase_uid: j.firebase_uid,
        eventNames: new Set(j.event_names),
        visitedPages: j.visited_pages,
        checkoutStatus: j.checkout_status,
        lastActivityAt: j.checkout_last_activity_at ?? j.updated_at,
        abandonmentCutoffIso,
      },
      journeyType
    );
    if (!okType) return false;

    if (!matchesPageFilter(j.visited_pages, pageFilters)) return false;

    return true;
  });

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginated = filtered.slice(startIdx, startIdx + pageSize);

  const convertedCount = filtered.filter((j) => j.converted).length;
  const totalRevenue = filtered.reduce((sum, j) => sum + Number(j.revenue ?? 0), 0);
  const validDurations = filtered
    .map((j) => Number(j.session_duration ?? 0))
    .filter((d) => Number.isFinite(d) && d >= 0 && d <= MAX_SESSION_DURATION_SECONDS);
  const avgDuration =
    validDurations.length > 0
      ? Math.round(validDurations.reduce((sum, d) => sum + d, 0) / validDurations.length)
      : 0;

  return NextResponse.json({
    journeys: paginated,
    totalCount,
    page: safePage,
    pageSize,
    totalPages,
    availablePages: Array.from(allVisitedPaths).sort(),
    analyticsSummary: {
      totalJourneys: totalCount,
      convertedCount,
      totalRevenue: Number(totalRevenue.toFixed(2)),
      avgDuration,
    },
  });
}
