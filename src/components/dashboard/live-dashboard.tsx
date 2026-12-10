"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  CreditCard,
  Eye,
  IndianRupee,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { EmptyState, ErrorBanner, LoadingSkeleton } from "@/components/ui/states";
import { VisitorIdentity } from "@/components/visitors/visitor-identity";
import { formatEventLabel, formatPageLabel, formatSourceLabel } from "@/lib/analytics/formatting";
import { calculateSessionDurationSeconds, formatDuration } from "@/lib/analytics/duration";
import {
  VisitorDetailDrawer,
  type LiveVisitorRow,
} from "@/components/visitors/visitor-detail-drawer";

interface DashboardSummary {
  range?: string;
  activeVisitors: number;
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
  visitorsToday: number;
  sessionsToday: number;
  pageViewsToday: number;
  totalLoginsToday: number;
  activeCarts: number;
  checkoutSessions: number;
  ordersToday: number;
  revenueToday: number;
  computedAt: string;
}

const DATE_RANGES = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "7d", label: "Last 7 Days" },
  { id: "30d", label: "Last 30 Days" },
  { id: "all", label: "All Time" },
];

function formatSessionDuration(startedAt: string, lastActivityAt: string): string {
  return formatDuration(
    calculateSessionDurationSeconds({
      startedAt,
      lastActivityAt,
    })
  );
}

const FILTERS = [
  { id: "all", label: "All Visitors" },
  { id: "anonymous", label: "Anonymous" },
  { id: "authenticated", label: "Logged-in Customers" },
  { id: "active_carts", label: "Active Carts" },
  { id: "checkout", label: "Checkout Visitors" },
  { id: "abandoned_carts", label: "Abandoned Carts" },
  { id: "converted", label: "Converted" },
];

export function LiveDashboard() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [visitors, setVisitors] = useState<LiveVisitorRow[]>([]);
  const [filter, setFilter] = useState("all");
  const [dateRange, setDateRange] = useState("today");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedVisitor, setSelectedVisitor] = useState<LiveVisitorRow | null>(null);
  const topScrollRef = useRef<HTMLDivElement | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const tableRef = useRef<HTMLTableElement | null>(null);
  const syncSourceRef = useRef<"top" | "bottom" | null>(null);
  const [tableScrollWidth, setTableScrollWidth] = useState<number>(1040);

  const fetchData = useCallback(async (isManualSync = false) => {
    if (isManualSync) {
      setSyncing(true);
    }
    try {
      const ts = Date.now();
      const [summaryRes, visitorsRes] = await Promise.all([
        fetch(`/api/analytics/summary?range=${encodeURIComponent(dateRange)}&_t=${ts}`, {
          cache: "no-store",
        }),
        fetch(`/api/visitors?filter=${encodeURIComponent(filter)}&limit=100&_t=${ts}`, {
          cache: "no-store",
        }),
      ]);
      if (!summaryRes.ok || !visitorsRes.ok) {
        const errPayload = await summaryRes.json().catch(() => ({}));
        setError(errPayload.error ?? "Unable to load live analytics.");
        return;
      }
      const summaryData = await summaryRes.json();
      const visitorsData = await visitorsRes.json();
      setSummary(summaryData);
      setVisitors(visitorsData.visitors ?? []);
      setLastSyncedAt(new Date().toLocaleTimeString());
      setError(null);
    } catch {
      setError("Network error loading dashboard data.");
    } finally {
      setLoading(false);
      if (isManualSync) {
        setSyncing(false);
      }
    }
  }, [filter, dateRange]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchData]);

  // Subscribe to Supabase Realtime updates so the dashboard updates automatically
  useEffect(() => {
    let channel: ReturnType<ReturnType<typeof createSupabaseBrowserClient>["channel"]> | null =
      null;
    try {
      const supabase = createSupabaseBrowserClient();
      channel = supabase
        .channel("crm-live-dashboard")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "visitor_sessions" },
          () => void fetchData()
        )
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "behaviour_events" },
          () => void fetchData()
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "cart_snapshots" },
          () => void fetchData()
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "checkout_sessions" },
          () => void fetchData()
        )
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "orders" },
          () => void fetchData()
        )
        .subscribe();
    } catch {
      // Fallback to manual refresh if Realtime channel cannot connect
    }

    return () => {
      if (channel) {
        try {
          createSupabaseBrowserClient().removeChannel(channel);
        } catch {
          // Ignore
        }
      }
    };
  }, [fetchData]);

  const syncScrollWidth = useCallback(() => {
    const tableEl = tableRef.current;
    const containerEl = tableScrollRef.current;
    if (!tableEl || !containerEl) return;
    const nextWidth = Math.max(tableEl.scrollWidth, containerEl.scrollWidth);
    setTableScrollWidth(nextWidth);
    if (
      topScrollRef.current &&
      Math.abs(topScrollRef.current.scrollLeft - containerEl.scrollLeft) >= 1
    ) {
      syncSourceRef.current = "bottom";
      topScrollRef.current.scrollLeft = containerEl.scrollLeft;
      requestAnimationFrame(() => {
        if (syncSourceRef.current === "bottom") syncSourceRef.current = null;
      });
    }
  }, []);

  useEffect(() => {
    syncScrollWidth();
    const tableEl = tableRef.current;
    const containerEl = tableScrollRef.current;
    if (!tableEl || !containerEl || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      syncScrollWidth();
    });
    observer.observe(tableEl);
    observer.observe(containerEl);
    return () => observer.disconnect();
  }, [syncScrollWidth, search, filter, visitors, loading]);

  const handleTopScroll = useCallback(() => {
    if (syncSourceRef.current === "bottom") {
      syncSourceRef.current = null;
      return;
    }
    const topEl = topScrollRef.current;
    const containerEl = tableScrollRef.current;
    if (!topEl || !containerEl) return;
    if (Math.abs(containerEl.scrollLeft - topEl.scrollLeft) >= 1) {
      syncSourceRef.current = "top";
      containerEl.scrollLeft = topEl.scrollLeft;
      requestAnimationFrame(() => {
        if (syncSourceRef.current === "top") syncSourceRef.current = null;
      });
    }
  }, []);

  const handleTableScroll = useCallback(() => {
    if (syncSourceRef.current === "top") {
      syncSourceRef.current = null;
      return;
    }
    const topEl = topScrollRef.current;
    const containerEl = tableScrollRef.current;
    if (!topEl || !containerEl) return;
    if (Math.abs(topEl.scrollLeft - containerEl.scrollLeft) >= 1) {
      syncSourceRef.current = "bottom";
      topEl.scrollLeft = containerEl.scrollLeft;
      requestAnimationFrame(() => {
        if (syncSourceRef.current === "bottom") syncSourceRef.current = null;
      });
    }
  }, []);

  const filteredVisitors = visitors.filter((v) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      v.visitor_id.toLowerCase().includes(q) ||
      (v.customer_name ?? "").toLowerCase().includes(q) ||
      (v.current_page ?? "").toLowerCase().includes(q) ||
      (v.source ?? "").toLowerCase().includes(q)
    );
  });

  const kpis = [
    { label: "Active Visitors", value: summary?.activeVisitors ?? 0, icon: Users, highlight: true },
    { label: "Unique Visitors", value: summary?.uniqueVisitors ?? summary?.visitorsToday ?? 0, icon: Users },
    { label: "New Visitors", value: summary?.newVisitors ?? 0, icon: Users },
    { label: "Returning Visitors", value: summary?.returningVisitors ?? 0, icon: Users },
    { label: "Total Sessions", value: summary?.totalSessions ?? summary?.sessionsToday ?? 0, icon: Activity },
    { label: "Avg Sessions / Visitor", value: summary?.avgSessionsPerVisitor ?? 0, icon: Activity },
    { label: "Total Page Views", value: summary?.totalPageViews ?? summary?.pageViewsToday ?? 0, icon: Eye },
    { label: "Pages / Session", value: summary?.pagesPerSession ?? 0, icon: Eye },
    { label: "Avg Session Duration", value: formatDuration(summary?.avgSessionDurationSec ?? 0), icon: Activity },
    { label: "Engaged Visitors", value: `${summary?.engagedVisitors ?? 0} (${summary?.engagementRate ?? 0}%)`, icon: TrendingUp },
    { label: "Product Views", value: summary?.productViews ?? 0, icon: Eye },
    { label: "Add-to-Cart Events", value: summary?.addToCartEvents ?? 0, icon: ShoppingCart },
    { label: "Checkout Initiations", value: summary?.checkoutInitiations ?? 0, icon: CreditCard },
    { label: "Successful Payments", value: summary?.successfulPayments ?? summary?.ordersToday ?? 0, icon: ShoppingBag },
    {
      label: "Verified Revenue",
      value: `₹${(summary?.revenue ?? summary?.revenueToday ?? 0).toLocaleString("en-IN")}`,
      icon: IndianRupee,
      highlight: true,
    },
    { label: "Conversion Rate", value: `${summary?.conversionRate ?? 0}%`, icon: TrendingUp },
    { label: "Active Carts", value: summary?.activeCarts ?? 0, icon: ShoppingCart },
    { label: "Cart Abandonment", value: `${summary?.cartAbandonmentRate ?? 0}%`, icon: ShoppingCart },
    { label: "Total Logins", value: summary?.totalLogins ?? summary?.totalLoginsToday ?? 0, icon: UserCheck },
    { label: "Logged-in Customers", value: summary?.uniqueLoggedInCustomers ?? 0, icon: UserCheck },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Customer behaviour overview and visitor activity on BuildMore.in."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              aria-label="Dashboard date range"
              className="h-8 rounded-md border border-border bg-card px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {DATE_RANGES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
            {lastSyncedAt && (
              <span className="text-[11px] text-muted-foreground tabular-nums hidden sm:inline">
                Synced {lastSyncedAt}
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={syncing}
              onClick={() => void fetchData(true)}
              className="gap-2"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing..." : "Sync Now"}
            </Button>
          </div>
        }
      />

      {error && <ErrorBanner message={error} />}

      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {kpis.map((kpi) => (
          <KpiCard
            key={kpi.label}
            label={kpi.label}
            value={kpi.value}
            icon={kpi.icon}
            highlight={kpi.highlight}
            loading={loading}
          />
        ))}
      </div>

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>Live Visitor Activity ({filteredVisitors.length})</CardTitle>
            <Input
              type="search"
              placeholder="Search visitor ID, customer, page, source..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:w-72"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <Button
                key={f.id}
                size="sm"
                variant={filter === f.id ? "default" : "outline"}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </Button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <LoadingSkeleton rows={6} />
          ) : filteredVisitors.length === 0 ? (
            <EmptyState
              title="No matching visitor sessions"
              description={
                search.trim()
                  ? "Try clearing your search query or switching visitor filters."
                  : "Recorded visitor activity from BuildMore.in will appear here automatically."
              }
            />
          ) : (
            <div>
              <div
                ref={topScrollRef}
                onScroll={handleTopScroll}
                className="overflow-x-auto overflow-y-hidden"
                aria-label="Top horizontal table scrollbar"
              >
                <div style={{ width: `${tableScrollWidth}px` }} className="h-px" />
              </div>
              <div ref={tableScrollRef} onScroll={handleTableScroll} className="overflow-x-auto">
                <table ref={tableRef} className="w-full min-w-[1040px] text-left text-xs">
                  <thead>
                    <tr className="h-10 border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3 font-medium whitespace-nowrap">Visitor</th>
                      <th className="py-2 pr-3 font-medium whitespace-nowrap">Current Page</th>
                      <th className="py-2 pr-3 font-medium whitespace-nowrap">Activity</th>
                      <th className="py-2 pr-3 font-medium whitespace-nowrap">Device</th>
                      <th className="py-2 pr-3 font-medium whitespace-nowrap w-[220px] min-w-[220px] max-w-[220px]">
                        Source
                      </th>
                      <th className="py-2 pr-3 font-medium text-right whitespace-nowrap">Duration</th>
                      <th className="py-2 pr-4 font-medium text-right whitespace-nowrap min-w-[130px]">
                        Cart Value
                      </th>
                      <th className="py-2 font-medium text-right whitespace-nowrap min-w-[110px]">
                        Last Activity
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredVisitors.map((v) => (
                      <tr
                        key={v.session_id}
                        onClick={() => setSelectedVisitor(v)}
                        className="cursor-pointer hover:bg-secondary/40 transition-colors"
                      >
                        <td className="py-2.5 pr-3 min-w-[240px]">
                          <VisitorIdentity
                            visitorId={v.visitor_id}
                            customerName={v.customer_name}
                            customerEmail={v.customer_email}
                            customerPhone={v.customer_phone}
                            firebaseUid={v.firebase_uid}
                            compact
                          />
                        </td>
                        <td
                          className="py-2.5 pr-3 max-w-[220px] truncate text-foreground"
                          title={formatPageLabel(v.current_page)}
                        >
                          {formatPageLabel(v.current_page)}
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <Badge variant="outline">
                            {formatEventLabel(v.current_activity ?? "browsing", {
                              pageUrl: v.current_page,
                            })}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-3 text-muted-foreground whitespace-nowrap">
                          {v.device_type ?? "desktop"}
                        </td>
                        <td
                          className="py-2.5 pr-3 text-muted-foreground whitespace-nowrap w-[220px] min-w-[220px] max-w-[220px] truncate"
                          title={v.source ?? "direct"}
                        >
                          {formatSourceLabel(v.source)}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                          {formatSessionDuration(v.started_at, v.last_activity_at)}
                        </td>
                        <td className="py-2.5 pr-4 text-right tabular-nums font-medium text-primary whitespace-nowrap min-w-[130px]">
                          ₹
                          {v.cart_value.toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="py-2.5 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                          {new Date(v.last_activity_at).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <VisitorDetailDrawer
        visitor={selectedVisitor}
        onClose={() => setSelectedVisitor(null)}
      />
    </div>
  );
}
