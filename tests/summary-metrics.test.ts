import test from "node:test";
import assert from "node:assert/strict";
import { computeSummaryMetrics } from "../src/lib/analytics/summary-metrics";

test("Case 1: One visitor opens the website 10 times -> 1 unique visitor", () => {
  const sessions = Array.from({ length: 10 }, (_, idx) => ({
    session_id: `ses_${idx + 1}`,
    visitor_id: "vis_repeat",
    customer_id: null,
    started_at: `2026-12-08T0${idx}:00:00.000Z`,
    last_activity_at: `2026-12-08T0${idx}:01:00.000Z`,
  }));
  const res = computeSummaryMetrics({
    profiles: [{ visitor_id: "vis_repeat", firebase_uid: null, first_seen_at: "2026-12-08T00:00:00.000Z" }],
    sessions,
    events: [],
    carts: [],
    payments: [],
    orders: [],
    rangeStartIso: "2026-12-07T18:30:00.000Z",
  });
  assert.equal(res.uniqueVisitors, 1);
  assert.equal(res.totalSessions, 10);
});

test("Case 2: One visitor opens 5 pages in one session -> 1 visitor, 1 session, 5 page views", () => {
  const events = Array.from({ length: 5 }, (_, idx) => ({
    event_id: `evt_pv_${idx + 1}`,
    visitor_id: "vis_1",
    session_id: "ses_1",
    customer_id: null,
    event_name: "page_view",
    page_url: idx === 0 ? "/" : `/p/product-${idx}`,
  }));
  const res = computeSummaryMetrics({
    profiles: [{ visitor_id: "vis_1", firebase_uid: null, first_seen_at: "2026-12-08T05:00:00.000Z" }],
    sessions: [
      {
        session_id: "ses_1",
        visitor_id: "vis_1",
        customer_id: null,
        started_at: "2026-12-08T05:00:00.000Z",
        last_activity_at: "2026-12-08T05:05:00.000Z",
      },
    ],
    events,
    carts: [],
    payments: [],
    orders: [],
    rangeStartIso: "2026-12-07T18:30:00.000Z",
  });
  assert.equal(res.uniqueVisitors, 1);
  assert.equal(res.totalSessions, 1);
  assert.equal(res.totalPageViews, 5);
  assert.equal(res.pagesPerSession, 5);
  assert.equal(res.productViews, 4);
  assert.equal(res.engagedVisitors, 1);
  assert.equal(res.avgSessionDurationSec, 300);
});

test("Case 3: One visitor returns after session timeout -> 1 visitor, 2 sessions", () => {
  const res = computeSummaryMetrics({
    profiles: [{ visitor_id: "vis_timeout", firebase_uid: null, first_seen_at: "2026-12-08T01:00:00.000Z" }],
    sessions: [
      {
        session_id: "ses_morning",
        visitor_id: "vis_timeout",
        customer_id: null,
        started_at: "2026-12-08T01:00:00.000Z",
        last_activity_at: "2026-12-08T01:10:00.000Z",
      },
      {
        session_id: "ses_evening",
        visitor_id: "vis_timeout",
        customer_id: null,
        started_at: "2026-12-08T10:00:00.000Z",
        last_activity_at: "2026-12-08T10:05:00.000Z",
      },
    ],
    events: [],
    carts: [],
    payments: [],
    orders: [],
    rangeStartIso: "2026-12-07T18:30:00.000Z",
  });
  assert.equal(res.uniqueVisitors, 1);
  assert.equal(res.totalSessions, 2);
});

test("Case 4 & 5: Anonymous visitor logs in and visits across multiple sessions -> 1 unique customer, multiple sessions", () => {
  const res = computeSummaryMetrics({
    profiles: [
      { visitor_id: "vis_anon_1", firebase_uid: "uid_rahul", first_seen_at: "2026-12-06T05:00:00.000Z" },
      { visitor_id: "vis_device_2", firebase_uid: "uid_rahul", first_seen_at: "2026-12-08T05:00:00.000Z" },
    ],
    sessions: [
      {
        session_id: "ses_a",
        visitor_id: "vis_anon_1",
        customer_id: "uid_rahul",
        started_at: "2026-12-08T03:00:00.000Z",
        last_activity_at: "2026-12-08T03:05:00.000Z",
      },
      {
        session_id: "ses_b",
        visitor_id: "vis_device_2",
        customer_id: "uid_rahul",
        started_at: "2026-12-08T06:00:00.000Z",
        last_activity_at: "2026-12-08T06:10:00.000Z",
      },
    ],
    events: [],
    carts: [],
    payments: [],
    orders: [],
    rangeStartIso: "2026-12-07T18:30:00.000Z",
  });
  assert.equal(res.uniqueVisitors, 1);
  assert.equal(res.returningVisitors, 1);
  assert.equal(res.newVisitors, 0);
  assert.equal(res.totalSessions, 2);
  assert.equal(res.uniqueLoggedInCustomers, 1);
});

test("Case 6: One visitor visits on 3 different days -> 1 unique visitor in 7-day metric", () => {
  const res = computeSummaryMetrics({
    profiles: [{ visitor_id: "vis_3days", firebase_uid: null, first_seen_at: "2026-12-05T05:00:00.000Z" }],
    sessions: [
      {
        session_id: "ses_d1",
        visitor_id: "vis_3days",
        customer_id: null,
        started_at: "2026-12-05T05:00:00.000Z",
        last_activity_at: "2026-12-05T05:05:00.000Z",
      },
      {
        session_id: "ses_d2",
        visitor_id: "vis_3days",
        customer_id: null,
        started_at: "2026-12-06T05:00:00.000Z",
        last_activity_at: "2026-12-06T05:05:00.000Z",
      },
      {
        session_id: "ses_d3",
        visitor_id: "vis_3days",
        customer_id: null,
        started_at: "2026-12-07T05:00:00.000Z",
        last_activity_at: "2026-12-07T05:05:00.000Z",
      },
    ],
    events: [],
    carts: [],
    payments: [],
    orders: [],
    rangeStartIso: "2026-12-01T18:30:00.000Z",
  });
  assert.equal(res.uniqueVisitors, 1);
  assert.equal(res.totalSessions, 3);
  assert.equal(res.avgSessionsPerVisitor, 3);
});

test("Case 7: Duplicate event submission is counted only once", () => {
  const duplicateEvt = {
    event_id: "evt_dup_1",
    visitor_id: "vis_dup",
    session_id: "ses_dup",
    customer_id: null,
    event_name: "page_view",
    page_url: "/p/tile-1",
  };
  const res = computeSummaryMetrics({
    profiles: [{ visitor_id: "vis_dup", firebase_uid: null, first_seen_at: "2026-12-08T05:00:00.000Z" }],
    sessions: [
      {
        session_id: "ses_dup",
        visitor_id: "vis_dup",
        customer_id: null,
        started_at: "2026-12-08T05:00:00.000Z",
        last_activity_at: "2026-12-08T05:02:00.000Z",
      },
    ],
    events: [duplicateEvt, { ...duplicateEvt }],
    carts: [],
    payments: [],
    orders: [],
    rangeStartIso: "2026-12-07T18:30:00.000Z",
  });
  assert.equal(res.totalPageViews, 1);
  assert.equal(res.productViews, 1);
});

test("Case 8: One customer logs in twice across 2 sessions -> 2 successful logins, 1 unique visitor", () => {
  const res = computeSummaryMetrics({
    profiles: [{ visitor_id: "vis_cust", firebase_uid: "uid_cust", first_seen_at: "2026-12-08T02:00:00.000Z" }],
    sessions: [
      {
        session_id: "ses_l1",
        visitor_id: "vis_cust",
        customer_id: "uid_cust",
        started_at: "2026-12-08T02:00:00.000Z",
        last_activity_at: "2026-12-08T02:05:00.000Z",
      },
      {
        session_id: "ses_l2",
        visitor_id: "vis_cust",
        customer_id: "uid_cust",
        started_at: "2026-12-08T08:00:00.000Z",
        last_activity_at: "2026-12-08T08:05:00.000Z",
      },
    ],
    events: [
      {
        event_id: "evt_auth_ses_l1",
        visitor_id: "vis_cust",
        session_id: "ses_l1",
        customer_id: "uid_cust",
        event_name: "authenticated",
        page_url: "/login",
      },
      {
        event_id: "evt_auth_ses_l2",
        visitor_id: "vis_cust",
        session_id: "ses_l2",
        customer_id: "uid_cust",
        event_name: "authenticated",
        page_url: "/login",
      },
    ],
    carts: [],
    payments: [],
    orders: [],
    rangeStartIso: "2026-12-07T18:30:00.000Z",
  });
  assert.equal(res.totalLogins, 2);
  assert.equal(res.uniqueVisitors, 1);
  assert.equal(res.uniqueLoggedInCustomers, 1);
});

