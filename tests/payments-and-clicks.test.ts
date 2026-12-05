import test from "node:test";
import assert from "node:assert/strict";
import { computePaymentMetrics } from "../src/lib/analytics/payment-metrics";
import { normalizeTrafficSource } from "../src/lib/analytics/attribution";

test("computePaymentMetrics excludes pending/cancelled from success rate denominator and deduplicates attempt_id", () => {
  const metrics = computePaymentMetrics([
    { attempt_id: "att_1", external_order_id: "ORD-1", payment_status: "successful", amount: 5000 },
    { attempt_id: "att_1", external_order_id: "ORD-1", payment_status: "successful", amount: 5000 }, // duplicate webhook
    { attempt_id: "att_2", external_order_id: "ORD-2", payment_status: "failed", amount: 2500 },
    { attempt_id: "att_3", external_order_id: "ORD-3", payment_status: "pending", amount: 1800 },
    { attempt_id: "att_4", external_order_id: "ORD-4", payment_status: "cancelled", amount: 900 },
    {
      attempt_id: "att_5",
      external_order_id: "ORD-5",
      payment_status: "partially_refunded",
      amount: 3000,
      refunded_amount: 1000,
    },
  ]);

  assert.equal(metrics.totalAttempts, 5);
  assert.equal(metrics.successfulPayments, 2);
  assert.equal(metrics.failedPayments, 1);
  assert.equal(metrics.pendingPayments, 1);
  assert.equal(metrics.cancelledPayments, 1);
  assert.equal(metrics.eligibleCompletedAttempts, 3);
  assert.equal(metrics.successRate, 66.67);
  assert.equal(metrics.failureRate, 33.33);
  assert.equal(metrics.totalVerifiedValue, 7000);
  assert.equal(metrics.totalRefundedValue, 1000);
});

test("normalizeTrafficSource classifies unknown unverified sources as Unknown", () => {
  assert.equal(normalizeTrafficSource({ source: "unknown", medium: "none" }), "Unknown");
  assert.equal(normalizeTrafficSource({ source: "(not set)", medium: "" }), "Unknown");
});
