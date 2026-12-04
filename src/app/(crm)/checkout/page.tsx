"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/ui/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { EmptyState, LoadingSkeleton } from "@/components/ui/states";
import type { CheckoutSession } from "@/types";

interface CheckoutResponse {
  abandonmentWindowMinutes: number;
  checkoutMetrics: {
    checkoutStarted: number;
    deliveryCompleted: number;
    paymentStepReached: number;
    paymentAttempted: number;
    paymentFailed: number;
    ordersCompleted: number;
    checkoutAbandonmentRate: number;
    dropoffSteps: Array<{ step: string; count: number }>;
  };
  recentCheckouts: CheckoutSession[];
}

export default function CheckoutPage() {
  const [range, setRange] = useState("30d");
  const [device, setDevice] = useState("all");
  const [data, setData] = useState<CheckoutResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(`/api/analytics/carts-checkout?range=${range}&device=${device}`);
        const json = await res.json();
        if (active) setData(json);
      } catch {
        if (active) setData(null);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [range, device]);

  const m = data?.checkoutMetrics;
  const funnelData = m
    ? [
      { step: "Started", count: m.checkoutStarted },
      { step: "Delivery Done", count: m.deliveryCompleted },
      { step: "Payment Step", count: m.paymentStepReached },
      { step: "Attempted", count: m.paymentAttempted },
      { step: "Completed", count: m.ordersCompleted },
    ]
    : [];

  const hasFunnelData = funnelData.some((f) => f.count > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Checkout Analytics"
        description="Step-by-step checkout funnel, payment attempts, and abandonment drop-off points."
        actions={
          <>
            <Select value={range} onChange={(e) => setRange(e.target.value)} aria-label="Date range">
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="all">All time</option>
            </Select>
            <Select value={device} onChange={(e) => setDevice(e.target.value)} aria-label="Device filter">
              <option value="all">All devices</option>
              <option value="desktop">Desktop</option>
              <option value="mobile">Mobile</option>
            </Select>
          </>
        }
      />

      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Checkout Started" value={m?.checkoutStarted ?? 0} loading={loading} />
        <KpiCard label="Delivery Completed" value={m?.deliveryCompleted ?? 0} loading={loading} />
        <KpiCard label="Payment Step Reached" value={m?.paymentStepReached ?? 0} loading={loading} />
        <KpiCard label="Payment Attempted" value={m?.paymentAttempted ?? 0} loading={loading} />
        <KpiCard label="Payment Failed" value={m?.paymentFailed ?? 0} loading={loading} />
        <KpiCard label="Orders Completed" value={m?.ordersCompleted ?? 0} highlight loading={loading} />
        <KpiCard
          label="Checkout Abandonment"
          value={`${m?.checkoutAbandonmentRate ?? 0}%`}
          highlight
          loading={loading}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Checkout Funnel</CardTitle>
            <CardDescription>Progression from checkout start to verified order.</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : !hasFunnelData ? (
              <EmptyState
                title="No checkout sessions recorded"
                description="Checkout funnel steps will populate as customers enter checkout."
                className="h-full"
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnelData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="step" stroke="var(--muted-foreground)" fontSize={12} />
                  <YAxis stroke="var(--muted-foreground)" fontSize={12} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      color: "var(--foreground)",
                      borderRadius: "8px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", color: "var(--muted-foreground)" }} />
                  <Bar dataKey="count" name="Sessions" fill="#ff7518" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Last Step Before Abandonment</CardTitle>
            <CardDescription>
              Inactive for &gt;{data?.abandonmentWindowMinutes ?? 30}m without order completion.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72 overflow-y-auto">
            {loading ? (
              <LoadingSkeleton rows={4} />
            ) : !m?.dropoffSteps?.length ? (
              <EmptyState
                title="No abandoned checkouts"
                description="Drop-off steps will appear if checkouts exceed the inactivity window."
                className="h-full"
              />
            ) : (
              <div className="space-y-2">
                {m.dropoffSteps.map((d) => (
                  <div
                    key={d.step}
                    className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-xs"
                  >
                    <span className="font-mono truncate">{d.step}</span>
                    <Badge variant="warning" className="tabular-nums">
                      {d.count}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
