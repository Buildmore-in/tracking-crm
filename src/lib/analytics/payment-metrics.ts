export type PaymentAttemptStatus =
  | "initiated"
  | "pending"
  | "successful"
  | "failed"
  | "cancelled"
  | "refunded"
  | "partially_refunded";

export interface PaymentAttemptLike {
  attempt_id: string;
  external_order_id: string;
  payment_status: PaymentAttemptStatus | string;
  amount: number;
  refunded_amount?: number | null;
}

export interface PaymentMetricsSummary {
  totalAttempts: number;
  successfulPayments: number;
  failedPayments: number;
  pendingPayments: number;
  cancelledPayments: number;
  refundedPayments: number;
  eligibleCompletedAttempts: number;
  successRate: number;
  failureRate: number;
  totalVerifiedValue: number;
  totalRefundedValue: number;
}

/**
 * Computes verified payment lifecycle metrics.
 * Success Rate = successfulPayments / (successfulPayments + failedPayments) * 100
 * Pending, initiated, and cancelled attempts are excluded from the denominator.
 */
export function computePaymentMetrics(attempts: PaymentAttemptLike[]): PaymentMetricsSummary {
  // Deduplicate by attempt_id in case caller passes ungrouped rows
  const unique = new Map<string, PaymentAttemptLike>();
  for (const a of attempts) {
    unique.set(a.attempt_id, a);
  }
  const rows = Array.from(unique.values());

  let successfulPayments = 0;
  let failedPayments = 0;
  let pendingPayments = 0;
  let cancelledPayments = 0;
  let refundedPayments = 0;
  let totalVerifiedValue = 0;
  let totalRefundedValue = 0;

  for (const row of rows) {
    const amount = Number(row.amount ?? 0);
    const refunded = Number(row.refunded_amount ?? 0);

    switch (row.payment_status) {
      case "successful":
        successfulPayments += 1;
        totalVerifiedValue += amount;
        break;
      case "failed":
        failedPayments += 1;
        break;
      case "pending":
      case "initiated":
        pendingPayments += 1;
        break;
      case "cancelled":
        cancelledPayments += 1;
        break;
      case "partially_refunded":
        successfulPayments += 1;
        refundedPayments += 1;
        totalVerifiedValue += Math.max(0, amount - refunded);
        totalRefundedValue += refunded;
        break;
      case "refunded":
        refundedPayments += 1;
        totalRefundedValue += refunded > 0 ? refunded : amount;
        break;
      default:
        break;
    }
  }

  const eligibleCompletedAttempts = successfulPayments + failedPayments;
  const successRate =
    eligibleCompletedAttempts > 0
      ? Number(((successfulPayments / eligibleCompletedAttempts) * 100).toFixed(2))
      : 0;
  const failureRate =
    eligibleCompletedAttempts > 0
      ? Number(((failedPayments / eligibleCompletedAttempts) * 100).toFixed(2))
      : 0;

  return {
    totalAttempts: rows.length,
    successfulPayments,
    failedPayments,
    pendingPayments,
    cancelledPayments,
    refundedPayments,
    eligibleCompletedAttempts,
    successRate,
    failureRate,
    totalVerifiedValue: Number(totalVerifiedValue.toFixed(2)),
    totalRefundedValue: Number(totalRefundedValue.toFixed(2)),
  };
}
