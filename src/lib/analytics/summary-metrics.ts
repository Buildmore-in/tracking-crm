import { calculateSessionDurationSeconds } from "./duration";

export interface SummaryProfileRow {
  visitor_id: string;
  firebase_uid: string | null;
  first_seen_at: string;
}

export interface SummarySessionRow {
  session_id: string;
  visitor_id: string;
  customer_id: string | null;
  started_at: string;
  last_activity_at: string;
}

export interface SummaryEventRow {
  event_id: string;
  visitor_id: string;
  session_id: string;
  customer_id: string | null;
  event_name: string;
  page_url: string | null;
}

export interface SummaryCartRow {
  cart_id: string;
  status: string;
  item_count: number;
}

export interface SummaryPaymentRow {
  attempt_id: string;
  external_order_id: string;
  visitor_id: string | null;
  customer_id: string | null;
  payment_status: string;
  amount: number;
  refunded_amount: number | null;
}

export interface SummaryOrderRow {
  external_order_id: string;
  visitor_id: string | null;
  customer_id: string | null;
  order_value: number;
  payment_status: string | null;
}

export interface ComputedSummaryMetrics {
  uniqueVisitors: number;
  newVisitors: number;
  returningVisitors: number;
  totalSessions: number;
  avgSessionsPerVisitor: number;
  totalPageViews: number;
  pagesPerSession: number;
  avgSessionDurationSec: number;
  engagedVisitors: number;
  engagementRate: number;
  productViews: number;
  addToCartEvents: number;
  checkoutInitiations: number;
  successfulPayments: number;
  convertedVisitors: number;
  conversionRate: number;
  revenue: number;
  abandonedCarts: number;
  cartAbandonmentRate: number;
  totalLogins: number;
  uniqueLoggedInCustomers: number;
}

const ENGAGED_EVENT_NAMES = new Set([
  "product_view",
  "category_view",
  "search",
  "add_to_cart",
  "cart_viewed",
  "cart_updated",
  "checkout_started",
  "checkout_funnel_started",
  "checkout_step_completed",
  "checkout_payment_submitted",
  "order_confirmed",
  "scroll_depth",
]);

export function computeSummaryMetrics(input: {
  profiles: SummaryProfileRow[];
  sessions: SummarySessionRow[];
  events: SummaryEventRow[];
  carts: SummaryCartRow[];
  payments: SummaryPaymentRow[];
  orders: SummaryOrderRow[];
  rangeStartIso: string | null;
}): ComputedSummaryMetrics {
  const profileByVisitor = new Map<string, SummaryProfileRow>();
  const firstSeenByCanonical = new Map<string, number>();

  const toCanonicalVisitor = (visitorId: string, customerId?: string | null): string => {
    if (customerId) return `cust:${customerId}`;
    const prof = profileByVisitor.get(visitorId);
    if (prof?.firebase_uid) return `cust:${prof.firebase_uid}`;
    return `vis:${visitorId}`;
  };

  for (const p of input.profiles) {
    profileByVisitor.set(p.visitor_id, p);
    const key = p.firebase_uid ? `cust:${p.firebase_uid}` : `vis:${p.visitor_id}`;
    const ts = new Date(p.first_seen_at).getTime();
    if (!Number.isNaN(ts)) {
      const prev = firstSeenByCanonical.get(key);
      if (prev === undefined || ts < prev) {
        firstSeenByCanonical.set(key, ts);
      }
    }
  }

  const seenSessions = new Map<string, SummarySessionRow>();
  const visitorSet = new Set<string>();
  const sessionsPerVisitor = new Map<string, number>();
  const loggedInCustomers = new Set<string>();
  let totalDurationSec = 0;
  let validDurationSessions = 0;

  for (const s of input.sessions) {
    if (seenSessions.has(s.session_id)) continue;
    seenSessions.set(s.session_id, s);

    const canonical = toCanonicalVisitor(s.visitor_id, s.customer_id);
    visitorSet.add(canonical);
    sessionsPerVisitor.set(canonical, (sessionsPerVisitor.get(canonical) ?? 0) + 1);

    if (s.customer_id) {
      loggedInCustomers.add(s.customer_id);
    }

    const durSec = calculateSessionDurationSeconds({
      startedAt: s.started_at,
      lastActivityAt: s.last_activity_at,
    });
    if (durSec !== null) {
      totalDurationSec += durSec;
      validDurationSessions += 1;
    }

    const startMs = new Date(s.started_at).getTime();
    if (!firstSeenByCanonical.has(canonical) && !Number.isNaN(startMs)) {
      firstSeenByCanonical.set(canonical, startMs);
    }
  }

  // Deduplicate events by event_id
  const seenEventIds = new Set<string>();
  const pageViewsPerVisitor = new Map<string, number>();
  const engagedVisitorSet = new Set<string>();
  const authSessionIds = new Set<string>();

  let totalPageViews = 0;
  let productViews = 0;
  let addToCartEvents = 0;
  let checkoutInitiations = 0;
  let totalLogins = 0;

  for (const evt of input.events) {
    if (seenEventIds.has(evt.event_id)) continue;
    seenEventIds.add(evt.event_id);

    const canonical = toCanonicalVisitor(evt.visitor_id, evt.customer_id);
    visitorSet.add(canonical);

    if (evt.customer_id) {
      loggedInCustomers.add(evt.customer_id);
    }

    if (evt.event_name === "page_view") {
      totalPageViews += 1;
      const pvCount = (pageViewsPerVisitor.get(canonical) ?? 0) + 1;
      pageViewsPerVisitor.set(canonical, pvCount);
      if (pvCount >= 2) {
        engagedVisitorSet.add(canonical);
      }
      if ((evt.page_url ?? "").split("?")[0]?.startsWith("/p/")) {
        productViews += 1;
      }
    } else if (evt.event_name === "product_view") {
      productViews += 1;
    } else if (evt.event_name === "add_to_cart") {
      addToCartEvents += 1;
    } else if (evt.event_name === "checkout_started") {
      checkoutInitiations += 1;
    } else if (evt.event_name === "authenticated") {
      totalLogins += 1;
      authSessionIds.add(evt.session_id);
    }

    if (ENGAGED_EVENT_NAMES.has(evt.event_name)) {
      engagedVisitorSet.add(canonical);
    }
  }

  // Fallback login count for authenticated sessions that didn't emit an explicit authenticated event
  for (const s of seenSessions.values()) {
    if (s.customer_id && !authSessionIds.has(s.session_id)) {
      totalLogins += 1;
    }
  }

  const rangeStartMs = input.rangeStartIso ? new Date(input.rangeStartIso).getTime() : null;
  let newVisitors = 0;
  let returningVisitors = 0;

  for (const canonical of visitorSet) {
    const firstSeenMs = firstSeenByCanonical.get(canonical);
    if (rangeStartMs !== null && firstSeenMs !== undefined) {
      if (firstSeenMs < rangeStartMs) {
        returningVisitors += 1;
      } else {
        newVisitors += 1;
      }
    } else {
      const sessCount = sessionsPerVisitor.get(canonical) ?? 1;
      if (sessCount > 1) {
        returningVisitors += 1;
      } else {
        newVisitors += 1;
      }
    }
  }

  const uniqueVisitors = visitorSet.size;
  const totalSessions = seenSessions.size;
  const avgSessionsPerVisitor =
    uniqueVisitors > 0 ? Number((totalSessions / uniqueVisitors).toFixed(2)) : 0;
  const pagesPerSession =
    totalSessions > 0 ? Number((totalPageViews / totalSessions).toFixed(2)) : 0;
  const avgSessionDurationSec =
    validDurationSessions > 0 ? Math.round(totalDurationSec / validDurationSessions) : 0;
  const engagedVisitors = engagedVisitorSet.size;
  const engagementRate =
    uniqueVisitors > 0 ? Number(((engagedVisitors / uniqueVisitors) * 100).toFixed(2)) : 0;

  // Verified payments & orders deduplicated by external_order_id
  const paidOrderIds = new Set<string>();
  const seenAttemptIds = new Set<string>();
  const convertedVisitorSet = new Set<string>();
  let revenue = 0;

  for (const p of input.payments) {
    if (seenAttemptIds.has(p.attempt_id)) continue;
    seenAttemptIds.add(p.attempt_id);
    if (p.payment_status !== "successful" && p.payment_status !== "partially_refunded") continue;

    paidOrderIds.add(p.external_order_id);
    if (p.payment_status === "successful") {
      revenue += Number(p.amount ?? 0);
    } else {
      revenue += Math.max(0, Number(p.amount ?? 0) - Number(p.refunded_amount ?? 0));
    }
    if (p.visitor_id || p.customer_id) {
      convertedVisitorSet.add(toCanonicalVisitor(p.visitor_id ?? p.customer_id ?? "", p.customer_id));
    }
  }

  for (const o of input.orders) {
    if (o.payment_status !== "paid" && o.payment_status !== "captured") continue;
    if (paidOrderIds.has(o.external_order_id)) continue;
    paidOrderIds.add(o.external_order_id);
    revenue += Number(o.order_value ?? 0);
    if (o.visitor_id || o.customer_id) {
      convertedVisitorSet.add(toCanonicalVisitor(o.visitor_id ?? o.customer_id ?? "", o.customer_id));
    }
  }

  const successfulPayments = paidOrderIds.size;
  const convertedVisitors = convertedVisitorSet.size;
  const conversionRate =
    uniqueVisitors > 0 ? Number(((convertedVisitors / uniqueVisitors) * 100).toFixed(2)) : 0;

  const uniqueCarts = new Map<string, SummaryCartRow>();
  for (const c of input.carts) {
    uniqueCarts.set(c.cart_id, c);
  }
  const totalCarts = uniqueCarts.size;
  const abandonedCarts = Array.from(uniqueCarts.values()).filter(
    (c) => c.status === "abandoned" && c.item_count > 0
  ).length;
  const cartAbandonmentRate =
    totalCarts > 0 ? Number(((abandonedCarts / totalCarts) * 100).toFixed(2)) : 0;

  return {
    uniqueVisitors,
    newVisitors,
    returningVisitors,
    totalSessions,
    avgSessionsPerVisitor,
    totalPageViews,
    pagesPerSession,
    avgSessionDurationSec,
    engagedVisitors,
    engagementRate,
    productViews,
    addToCartEvents,
    checkoutInitiations,
    successfulPayments,
    convertedVisitors,
    conversionRate,
    revenue: Number(revenue.toFixed(2)),
    abandonedCarts,
    cartAbandonmentRate,
    totalLogins,
    uniqueLoggedInCustomers: loggedInCustomers.size,
  };
}

