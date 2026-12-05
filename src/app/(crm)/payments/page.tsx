"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, IndianRupee } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/ui/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { EmptyState, LoadingSkeleton } from "@/components/ui/states";
import { VisitorIdentity } from "@/components/visitors/visitor-identity";
import type { PaymentMetricsSummary } from "@/lib/analytics/payment-metrics";

interface PaymentAttemptRow {
  id: string;
  attempt_id: string;
  external_order_id: string;
  transaction_id: string | null;
  provider: string;
  payment_status: string;
  order_lifecycle_status: string;
  payment_method: string | null;
  amount: number;
  refunded_amount: number;
  currency: string;
  visitor_id: string | null;
  customer_name: string | null;
  customer_email: string | null;
  firebase_uid: string | null;
  verified_at: string;
}

function CopyRef({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    try {
      navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  }

  return (
    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span className="font-mono truncate max-w-[160px]" title={value}>
        Ref: {value}
      </span>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Copy reference ${value}`}
        className="inline-flex h-4 items-center gap-0.5 rounded border border-border bg-card px-1 text-[10px] hover:bg-secondary hover:text-foreground"
      >
        {copied ? <Check className="h-2.5 w-2.5 text-emerald-500" /> : <Copy className="h-2.5 w-2.5" />}
      </button>
    </div>
  );
}

function statusBadgeVariant(status: string): "success" | "destructive" | "warning" | "outline" {
  if (status === "successful") return "success";
  if (status === "failed") return "destructive";
  if (status === "pending" || status === "initiated" || status === "partially_refunded") {
    return "warning";
  }
  return "outline";
}

export default function PaymentsPage() {
  const [dateRange, setDateRange] = useState("30d");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [status, setStatus] = useState("all");
  const [method, setMethod] = useState("all");
  const [q, setQ] = useState("");
  const [metrics, setMetrics] = useState<PaymentMetricsSummary | null>(null);
  const [attempts, setAttempts] = useState<PaymentAttemptRow[]>([]);
  const [availableMethods, setAvailableMethods] = useState<string[]>([]);
  const [formulaNote, setFormulaNote] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ dateRange, status, method });
    if (dateRange === "custom" && startDate) params.set("startDate", startDate);
    if (dateRange === "custom" && endDate) params.set("endDate", endDate);
    if (q.trim()) params.set("q", q.trim());

    fetch(`/api/analytics/payments?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setMetrics(data.metrics ?? null);
        setAttempts(data.attempts ?? []);
        setAvailableMethods(data.availableMethods ?? []);
        setFormulaNote(data.formulaNote ?? "");
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dateRange, startDate, endDate, status, method, q]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment Analytics"
        description="Server-verified payment attempts, success/failure rates, and refund tracking."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search Order ID, Ref, Customer..."
              aria-label="Search payment attempts"
              className="w-full sm:w-56"
            />
            <Select value={dateRange} onChange={(e) => setDateRange(e.target.value)} aria-label="Date range">
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
              <option value="custom">Custom Range</option>
              <option value="all">All Time</option>
            </Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Payment status">
              <option value="all">All Statuses</option>
              <option value="successful">Successful</option>
              <option value="failed">Failed</option>
              <option value="pending">Pending</option>
              <option value="initiated">Initiated</option>
              <option value="cancelled">Cancelled</option>
              <option value="refunded">Refunded</option>
              <option value="partially_refunded">Partially Refunded</option>
            </Select>
            <Select value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Payment method">
              <option value="all">All Methods</option>
              {availableMethods.map((m) => (
                <option key={m} value={m}>
                  {m.toUpperCase()}
                </option>
              ))}
            </Select>
          </div>
        }
      />

      {dateRange === "custom" && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">From:</span>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-40"
            />
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">To:</span>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-40"
            />
          </div>
        </div>
      )}

      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total Payment Attempts" value={metrics?.totalAttempts ?? 0} loading={loading} />
        <KpiCard
          label="Successful Payments"
          value={metrics?.successfulPayments ?? 0}
          highlight
          loading={loading}
        />
        <KpiCard label="Failed Payments" value={metrics?.failedPayments ?? 0} loading={loading} />
        <KpiCard label="Pending Payments" value={metrics?.pendingPayments ?? 0} loading={loading} />
        <KpiCard
          label="Payment Success Rate"
          value={`${metrics?.successRate ?? 0}%`}
          highlight
          loading={loading}
        />
        <KpiCard
          label="Payment Failure Rate"
          value={`${metrics?.failureRate ?? 0}%`}
          loading={loading}
        />
        <KpiCard
          label="Verified Payment Value"
          value={`₹${(metrics?.totalVerifiedValue ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          icon={IndianRupee}
          highlight
          loading={loading}
        />
        <KpiCard
          label="Total Refunded Value"
          value={`₹${(metrics?.totalRefundedValue ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          loading={loading}
        />
      </div>

      {formulaNote && (
        <p className="text-xs text-muted-foreground rounded-lg border border-border bg-muted/40 px-4 py-2.5">
          {formulaNote}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Payment Attempts ({attempts.length})</CardTitle>
          <CardDescription>
            Idempotent, server-verified transactions from Razorpay / BuildMore order webhooks.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingSkeleton rows={6} />
          ) : attempts.length === 0 ? (
            <EmptyState
              title="No payment attempts recorded"
              description="Verified payment attempts synced via /api/payments/sync or /api/orders/sync will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-xs">
                <thead>
                  <tr className="h-10 border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Customer</th>
                    <th className="py-2 pr-3 font-medium">Order</th>
                    <th className="py-2 pr-3 font-medium">Payment Status</th>
                    <th className="py-2 pr-4 font-medium text-right whitespace-nowrap min-w-[130px]">
                      Amount
                    </th>
                    <th className="py-2 pr-3 font-medium">Method</th>
                    <th className="py-2 font-medium text-right whitespace-nowrap">Attempt Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {attempts.map((a) => (
                    <tr key={a.attempt_id} className="hover:bg-secondary/30 transition-colors">
                      <td className="py-2.5 pr-3 min-w-[220px]">
                        {a.visitor_id ? (
                          <VisitorIdentity
                            visitorId={a.visitor_id}
                            customerName={a.customer_name}
                            customerEmail={a.customer_email}
                            firebaseUid={a.firebase_uid}
                            compact
                          />
                        ) : (
                          <div>
                            <span className="font-medium text-foreground">Anonymous Customer</span>
                            <CopyRef value={a.attempt_id} />
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="font-mono text-foreground">{a.external_order_id}</span>
                        <p className="text-[11px] text-muted-foreground">
                          {a.order_lifecycle_status.replace(/_/g, " ")}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <Badge variant={statusBadgeVariant(a.payment_status)}>
                          {a.payment_status.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-4 text-right tabular-nums font-medium text-primary whitespace-nowrap">
                        ₹
                        {a.amount.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap uppercase text-muted-foreground">
                        {a.payment_method || "—"}
                      </td>
                      <td className="py-2.5 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                        {new Date(a.verified_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
