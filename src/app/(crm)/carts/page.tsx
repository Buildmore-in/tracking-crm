"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { VisitorIdentity } from "@/components/visitors/visitor-identity";
import type { CartSnapshot } from "@/types";

interface CartProductStat {
  product_id: string;
  product_name: string;
  category: string;
  brand: string;
  cartCount: number;
  totalQuantity: number;
  totalValue: number;
}

interface EnrichedCartSnapshot extends CartSnapshot {
  customer_name?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  firebase_uid?: string | null;
}

interface CartAnalyticsResponse {
  abandonmentWindowMinutes: number;
  cartMetrics: {
    totalCarts: number;
    activeCarts: number;
    abandonedCarts: number;
    convertedCarts: number;
    cartAbandonmentRate: number;
    averageCartValue: number;
    productsAdded: number;
    productsRemoved: number;
    cartUpdates: number;
  };
  topCartProducts?: CartProductStat[];
  recentCarts: EnrichedCartSnapshot[];
}

const BAR_COLORS = ["#10b981", "#f59e0b", "#38bdf8", "#ff7518", "#a78bfa"];

export default function CartsPage() {
  const [range, setRange] = useState("30d");
  const [device, setDevice] = useState("all");
  const [customerType, setCustomerType] = useState("all");
  const [data, setData] = useState<CartAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(
          `/api/analytics/carts-checkout?range=${range}&device=${device}&customerType=${customerType}`
        );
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
  }, [range, device, customerType]);

  const metrics = data?.cartMetrics;
  const chartData = metrics
    ? [
      { name: "Active", count: metrics.activeCarts },
      { name: "Abandoned", count: metrics.abandonedCarts },
      { name: "Converted", count: metrics.convertedCarts },
      { name: "Added Events", count: metrics.productsAdded },
      { name: "Removed Events", count: metrics.productsRemoved },
    ]
    : [];

  const hasChartData = chartData.some((d) => d.count > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cart Analytics"
        description={`Abandonment is defined after ${data?.abandonmentWindowMinutes ?? 30} minutes of cart inactivity without order conversion.`}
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
              <option value="tablet">Tablet</option>
            </Select>
            <Select
              value={customerType}
              onChange={(e) => setCustomerType(e.target.value)}
              aria-label="Customer type filter"
            >
              <option value="all">All customers</option>
              <option value="anonymous">Anonymous</option>
              <option value="authenticated">Logged-in</option>
            </Select>
          </>
        }
      />

      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total Carts Created" value={metrics?.totalCarts ?? 0} loading={loading} />
        <KpiCard label="Active Carts" value={metrics?.activeCarts ?? 0} loading={loading} />
        <KpiCard label="Abandoned Carts" value={metrics?.abandonedCarts ?? 0} loading={loading} />
        <KpiCard
          label="Abandonment Rate"
          value={`${metrics?.cartAbandonmentRate ?? 0}%`}
          highlight
          loading={loading}
        />
        <KpiCard
          label="Average Cart Value"
          value={`₹${(metrics?.averageCartValue ?? 0).toLocaleString("en-IN")}`}
          highlight
          loading={loading}
        />
        <KpiCard label="Products Added" value={metrics?.productsAdded ?? 0} loading={loading} />
        <KpiCard label="Products Removed" value={metrics?.productsRemoved ?? 0} loading={loading} />
        <KpiCard label="Cart Updates" value={metrics?.cartUpdates ?? 0} loading={loading} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cart Lifecycle Breakdown</CardTitle>
          <CardDescription>Snapshot status and item-level cart actions.</CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {loading ? (
            <LoadingSkeleton rows={5} />
          ) : !hasChartData ? (
            <EmptyState
              title="No cart activity yet"
              description="Cart snapshots and add/remove events will populate this chart."
              className="h-full"
            />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" stroke="var(--muted-foreground)" fontSize={12} />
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
                <Bar dataKey="count" name="Cart Count / Events" radius={[6, 6, 0, 0]}>
                  {chartData.map((_, idx) => (
                    <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Products in Carts ({data?.topCartProducts?.length ?? 0})</CardTitle>
          <CardDescription>
            Actual products recorded in active, abandoned, and converted customer carts.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingSkeleton rows={5} />
          ) : !data?.topCartProducts?.length ? (
            <EmptyState
              title="No cart products recorded"
              description="Products added to customer carts will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="h-10 border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Product</th>
                    <th className="py-2 pr-3 font-medium">Category</th>
                    <th className="py-2 pr-3 font-medium">Brand</th>
                    <th className="py-2 pr-3 font-medium text-right">Carts</th>
                    <th className="py-2 pr-3 font-medium text-right">Qty</th>
                    <th className="py-2 font-medium text-right">Total Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.topCartProducts.map((p) => (
                    <tr key={p.product_id} className="h-12 hover:bg-secondary/30 transition-colors">
                      <td className="py-2.5 pr-3 font-medium max-w-[260px] truncate" title={p.product_name}>
                        {p.product_name}
                      </td>
                      <td className="py-2.5 pr-3 text-muted-foreground whitespace-nowrap">{p.category}</td>
                      <td className="py-2.5 pr-3 text-muted-foreground whitespace-nowrap">{p.brand}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{p.cartCount}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{p.totalQuantity}</td>
                      <td className="py-2.5 text-right tabular-nums text-primary font-medium whitespace-nowrap">
                        ₹{Number(p.totalValue).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent Cart Snapshots ({data?.recentCarts?.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingSkeleton rows={5} />
          ) : !data?.recentCarts?.length ? (
            <EmptyState
              title="No cart snapshots recorded"
              description="Cart snapshots are captured when shoppers add or update items."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="h-10 border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Cart ID</th>
                    <th className="py-2 pr-3 font-medium">Visitor</th>
                    <th className="py-2 pr-3 font-medium text-right">Items</th>
                    <th className="py-2 pr-3 font-medium text-right">Cart Value</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 font-medium text-right">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.recentCarts.map((c) => (
                    <tr key={c.cart_id} className="h-12 hover:bg-secondary/30 transition-colors">
                      <td className="py-2.5 pr-3 font-mono max-w-[150px] truncate" title={c.cart_id}>
                        {c.cart_id}
                      </td>
                      <td className="py-2.5 pr-3 min-w-[240px]">
                        <VisitorIdentity
                          visitorId={c.visitor_id}
                          customerName={c.customer_name}
                          customerEmail={c.customer_email}
                          customerPhone={c.customer_phone}
                          firebaseUid={c.firebase_uid}
                          compact
                        />
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{c.item_count}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums text-primary font-medium whitespace-nowrap">
                        ₹{Number(c.cart_value).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <Badge variant={c.status === "converted" ? "success" : "outline"}>
                          {c.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                        {new Date(c.updated_at).toLocaleString()}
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
