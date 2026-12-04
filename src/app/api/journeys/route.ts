import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";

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

    const orderedEvents = events ?? [];
    const enrichedEvents = orderedEvents.map((evt, idx) => {
      let nextPage: string | null = null;
      for (let j = idx + 1; j < orderedEvents.length; j++) {
        if (orderedEvents[j].page_url && orderedEvents[j].page_url !== evt.page_url) {
          nextPage = orderedEvents[j].page_url;
          break;
        }
      }
      return {
        ...evt,
        next_page: nextPage,
      };
    });

    return NextResponse.json({
      journey,
      session,
      events: enrichedEvents,
    });
  }

  // Return recent journeys + aggregated page transitions from recorded events
  const [{ data: journeys }, { data: recentPageEvents }] = await Promise.all([
    supabase
      .from("customer_journeys")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(50),
    supabase
      .from("behaviour_events")
      .select("session_id, event_name, page_url, occurred_at")
      .in("event_name", ["page_view", "add_to_cart", "remove_from_cart", "checkout_started", "checkout_payment_submitted", "session_ended"])
      .order("occurred_at", { ascending: true })
      .limit(1000),
  ]);

  const transitionsMap = new Map<string, { from: string; to: string; count: number }>();
  const eventsBySession = new Map<string, Array<{ event_name: string; page_url: string | null }>>();

  for (const evt of recentPageEvents ?? []) {
    const list = eventsBySession.get(evt.session_id) ?? [];
    list.push(evt);
    eventsBySession.set(evt.session_id, list);
  }

  for (const list of eventsBySession.values()) {
    for (let i = 0; i < list.length - 1; i++) {
      const fromLabel = list[i].page_url || list[i].event_name;
      const toLabel =
        list[i + 1].event_name === "session_ended"
          ? "Exit"
          : list[i + 1].page_url || list[i + 1].event_name;
      if (fromLabel === toLabel) continue;
      const key = `${fromLabel} -> ${toLabel}`;
      const existing = transitionsMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        transitionsMap.set(key, { from: fromLabel, to: toLabel, count: 1 });
      }
    }
  }

  const transitions = Array.from(transitionsMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);

  return NextResponse.json({
    journeys: journeys ?? [],
    transitions,
  });
}
