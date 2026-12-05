"use client";

import React, { useEffect, useState } from "react";
import { Monitor, MousePointerClick, Smartphone, Tablet } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/ui/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { EmptyState, LoadingSkeleton } from "@/components/ui/states";

interface ClickSummary {
  totalClicks: number;
  mostClickedPage: string;
  mostClickedElement: string;
  mostClickedProduct: string;
  mostClickedCategory: string;
  mostClickedAction: string;
  clicksLeadingToCart: number;
}

interface ElementMetric {
  element: string;
  category: string;
  clicks: number;
  uniqueSessions: number;
  clickRate: number;
}

interface PointCluster {
  xPct: number;
  yPct: number;
  element: string;
  pageName: string;
  clicks: number;
  uniqueSessions: number;
  percentage: number;
}

const SOURCE_OPTIONS = [
  "all",
  "Google Ads",
  "Meta Ads",
  "Organic Search",
  "Direct",
  "Referral",
  "WhatsApp",
  "Email",
  "Other",
  "Unknown",
];

export default function ClickHeatmapPage() {
  const [pageUrl, setPageUrl] = useState("all");
  const [dateRange, setDateRange] = useState("30d");
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [category, setCategory] = useState("all");
  const [source, setSource] = useState("all");

  const [summary, setSummary] = useState<ClickSummary | null>(null);
  const [elementMetrics, setElementMetrics] = useState<ElementMetric[]>([]);
  const [pointClusters, setPointClusters] = useState<PointCluster[]>([]);
  const [availablePages, setAvailablePages] = useState<Array<{ path: string; label: string }>>([]);
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ pageUrl, dateRange, device, category, source });
    fetch(`/api/analytics/clicks?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setSummary(data.summary ?? null);
        setElementMetrics(data.elementMetrics ?? []);
        setPointClusters(data.pointClusters ?? []);
        setAvailablePages(data.availablePages ?? []);
        setAvailableCategories(data.availableCategories ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pageUrl, dateRange, device, category, source]);

  const maxPointClicks = Math.max(...pointClusters.map((p) => p.clicks), 1);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Click Analytics & Heatmap"
        description="Metrics-based click point distribution and element engagement without website rendering."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={device === "desktop" ? "default" : "outline"}
              onClick={() => setDevice("desktop")}
              className="gap-1.5"
            >
              <Monitor className="h-3.5 w-3.5" />
              Desktop
            </Button>
            <Button
              size="sm"
              variant={device === "tablet" ? "default" : "outline"}
              onClick={() => setDevice("tablet")}
              className="gap-1.5"
            >
              <Tablet className="h-3.5 w-3.5" />
              Tablet
            </Button>
            <Button
              size="sm"
              variant={device === "mobile" ? "default" : "outline"}
              onClick={() => setDevice("mobile")}
              className="gap-1.5"
            >
              <Smartphone className="h-3.5 w-3.5" />
              Mobile
            </Button>
          </div>
        }
      />

      <Card>
        <CardContent className="p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select value={pageUrl} onChange={(e) => setPageUrl(e.target.value)} aria-label="Page filter">
              <option value="all">All Tracked Pages</option>
              {availablePages.map((p) => (
                <option key={p.path} value={p.path}>
                  {p.label}
                </option>
              ))}
            </Select>

            <Select value={dateRange} onChange={(e) => setDateRange(e.target.value)} aria-label="Date range">
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
              <option value="all">All Time</option>
            </Select>

            <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category filter">
              <option value="all">All Categories</option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>

            <Select value={source} onChange={(e) => setSource(e.target.value)} aria-label="Traffic source">
              {SOURCE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt === "all" ? "All Traffic Sources" : opt}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          label="Most Clicked Page"
          value={summary?.mostClickedPage ?? "—"}
          icon={MousePointerClick}
          highlight
          loading={loading}
        />
        <KpiCard
          label="Most Clicked Element"
          value={summary?.mostClickedElement ?? "—"}
          highlight
          loading={loading}
        />
        <KpiCard
          label="Most Clicked Product"
          value={summary?.mostClickedProduct ?? "—"}
          loading={loading}
        />
        <KpiCard
          label="Most Clicked Category"
          value={summary?.mostClickedCategory ?? "—"}
          loading={loading}
        />
        <KpiCard
          label="Most Clicked Action"
          value={summary?.mostClickedAction ?? "—"}
          loading={loading}
        />
        <KpiCard
          label="Clicks Leading to Cart"
          value={summary?.clicksLeadingToCart ?? 0}
          loading={loading}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Clicked Elements ({elementMetrics.length})</CardTitle>
            <CardDescription>
              Ranked element interactions for {device} sessions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : elementMetrics.length === 0 ? (
              <EmptyState
                title="No click data recorded for this page and date range."
                description="Recorded element clicks from BuildMore.in will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="h-10 border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Clicked Element</th>
                      <th className="py-2 pr-3 font-medium">Category</th>
                      <th className="py-2 pr-3 font-medium text-right">Clicks</th>
                      <th className="py-2 pr-3 font-medium text-right">Unique Sessions</th>
                      <th className="py-2 font-medium text-right">Click Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {elementMetrics.map((el) => (
                      <tr key={el.element} className="h-11 hover:bg-secondary/30 transition-colors">
                        <td className="py-2 pr-3 font-medium">{el.element}</td>
                        <td className="py-2 pr-3">
                          <Badge variant="outline">{el.category}</Badge>
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums text-primary font-semibold">
                          {el.clicks}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">{el.uniqueSessions}</td>
                        <td className="py-2 text-right tabular-nums">{el.clickRate}%</td>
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
            <CardTitle className="flex items-center justify-between gap-2">
              <span>Normalized Click Point Map</span>
              <Badge variant="outline" className="capitalize">
                {device} Viewport
              </Badge>
            </CardTitle>
            <CardDescription>
              Page-independent coordinate clusters for {device} viewports only (never mixed across devices).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : pointClusters.length === 0 ? (
              <EmptyState
                title="No click data recorded for this page and date range."
                description="Coordinate clusters appear when click coordinates are recorded."
                className="h-80"
              />
            ) : (
              <div className="relative h-80 w-full rounded-lg border border-border bg-muted/40 overflow-hidden">
                {pointClusters.map((pt, idx) => {
                  const intensity = pt.clicks / maxPointClicks;
                  const size = Math.round(14 + intensity * 20);
                  return (
                    <div
                      key={`${pt.xPct}-${pt.yPct}-${idx}`}
                      title={`${pt.pageName} · ${pt.element}: ${pt.clicks} clicks (${pt.uniqueSessions} sessions, ${pt.percentage}%)`}
                      className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary bg-primary/45 transition-transform hover:scale-125"
                      style={{
                        left: `${pt.xPct}%`,
                        top: `${pt.yPct}%`,
                        width: `${size}px`,
                        height: `${size}px`,
                      }}
                    />
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
