import test from "node:test";
import assert from "node:assert/strict";
import {
  matchesJourneyType,
  matchesPageFilter,
  matchesSearchQuery,
  resolveDateWindow,
} from "../src/lib/analytics/journey-filters";

test("matchesSearchQuery supports full/partial visitor ID, session ID, customer name, and phone", () => {
  const record = {
    visitor_id: "vis_9332058e-b405-4ae9-bad9-211696412345",
    session_id: "ses_abc12345-6789",
    customer_id: "uid_rahul_01",
    customer_name: "Rahul Sharma",
    customer_phone: "+919876543210",
  };

  assert.equal(matchesSearchQuery(record, "vis_9332058e-b405-4ae9-bad9-211696412345"), true);
  assert.equal(matchesSearchQuery(record, "9332058e"), true);
  assert.equal(matchesSearchQuery(record, "ses_abc12345"), true);
  assert.equal(matchesSearchQuery(record, "rahul"), true);
  assert.equal(matchesSearchQuery(record, "987654"), true);
  assert.equal(matchesSearchQuery(record, "nonexistent"), false);
});

test("resolveDateWindow computes deterministic IST boundaries for today, yesterday, 7d, 30d, and custom", () => {
  const fixedNow = new Date("2026-12-05T06:00:00.000Z"); // 11:30 IST on 2026-12-05

  const today = resolveDateWindow({ dateRange: "today", now: fixedNow });
  assert.equal(today.startIso, "2026-12-04T18:30:00.000Z");
  assert.equal(today.endIso, "2026-12-05T18:29:59.999Z");

  const yesterday = resolveDateWindow({ dateRange: "yesterday", now: fixedNow });
  assert.equal(yesterday.startIso, "2026-12-03T18:30:00.000Z");
  assert.equal(yesterday.endIso, "2026-12-04T18:29:59.999Z");

  const d7 = resolveDateWindow({ dateRange: "7d", now: fixedNow });
  assert.equal(d7.startIso, "2026-11-28T18:30:00.000Z");

  const d30 = resolveDateWindow({ dateRange: "30d", now: fixedNow });
  assert.equal(d30.startIso, "2026-11-05T18:30:00.000Z");

  const custom = resolveDateWindow({
    dateRange: "custom",
    startDate: "2026-11-10",
    endDate: "2026-11-15",
  });
  assert.equal(custom.startIso, "2026-11-09T18:30:00.000Z");
  assert.equal(custom.endIso, "2026-11-15T18:29:59.999Z");
});

test("matchesJourneyType and matchesPageFilter work together for combined filtering", () => {
  const ctx = {
    journey_status: "cart_active",
    converted: false,
    customer_id: null,
    firebase_uid: null,
    eventNames: new Set(["page_view", "product_viewed", "add_to_cart"]),
    visitedPages: ["/", "/p/ultratech-cement-50kg?gclid=123"],
    checkoutStatus: null,
    lastActivityAt: "2026-12-04T10:00:00.000Z",
    abandonmentCutoffIso: "2026-12-05T10:00:00.000Z",
  };

  assert.equal(matchesJourneyType(ctx, "add_to_cart"), true);
  assert.equal(matchesJourneyType(ctx, "anonymous"), true);
  assert.equal(matchesJourneyType(ctx, "product_page"), true);
  assert.equal(matchesJourneyType(ctx, "logged_in"), false);
  assert.equal(matchesJourneyType(ctx, "abandoned_checkout"), false);

  assert.equal(matchesPageFilter(ctx.visitedPages, ["product"]), true);
  assert.equal(matchesPageFilter(ctx.visitedPages, ["home"]), true);
  assert.equal(matchesPageFilter(ctx.visitedPages, ["checkout"]), false);
});

test("matchesJourneyType accurately identifies abandoned_checkout", () => {
  const abandonedCtx = {
    journey_status: "checkout_started",
    converted: false,
    customer_id: "uid_1",
    firebase_uid: "uid_1",
    eventNames: new Set(["checkout_started"]),
    visitedPages: ["/checkout"],
    checkoutStatus: "in_progress",
    lastActivityAt: "2026-12-05T08:00:00.000Z",
    abandonmentCutoffIso: "2026-12-05T09:00:00.000Z",
  };

  assert.equal(matchesJourneyType(abandonedCtx, "abandoned_checkout"), true);
  assert.equal(matchesJourneyType({ ...abandonedCtx, converted: true }, "abandoned_checkout"), false);
});
