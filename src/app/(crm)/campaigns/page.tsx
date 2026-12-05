"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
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

interface CampaignSummary {
  totalSessions: number;
  totalVisitors: number;
  paymentAttempts: number;
  successfulPayments: number;
  paymentConversionRate: number;
  verifiedRevenue: number;
  failedPaymentRate: number;
  abandonedCarts: number;
  cartAbandonmentRate: number;
}

interface SourceMetric {
  source: string;
  sessions: number;
  paymentAttempts: number;
  successfulPayments: number;
  conversionRate: number;
  revenue: number;
  abandonedCarts: number;
}

interface CampaignMetric {
  campaign: string;
  campaignId: string | null;
  source: string;
  medium: string;
  sessions: number;
  paymentAttempts: number;
  successfulPayments: number;
  conversionRate: number;
  revenue: number;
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

function CopyCampaignId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    try {
      navigator.clipboard.writeText(id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  }

  return (
    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span className="font-mono">ID: {id}</span>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Copy campaign ID ${id}`}
        className="inline-flex h-4 items-center gap-0.5 rounded border border-border bg-card px-1 text-[10px] hover:bg-secondary hover:text-foreground"
      >
        {copied ? <Check className="h-2.5 w-2.5 text-emerald-500" /> : <Copy className="h-2.5 w-2.5" />}
      </button>
    </div>
  );
}

export default function CampaignsPage() {
  const [range, setRange] = useState("30d");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [summary, setSummary] = useState<CampaignSummary | null>(null);
  const [bySource, setBySource] = useState<SourceMetric[]>([]);
  const [byCampaign, setByCampaign] = useState<CampaignMetric[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(
      `/api/analytics/campaigns?range=${encodeURIComponent(range)}&source=${encodeURIComponent(sourceFilter)}`
    )
      .then((res) => res.json())
      .then((data) => {
        if (active) {
          setSummary(data.summary ?? null);
          setBySource(data.bySource ?? []);
          setByCampaign(data.byCampaign ?? []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range, sourceFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campaign & Marketing Analytics"
        description="Verified traffic source attribution, payment conversion, and deduplicated revenue."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={range} onChange={(e) => setRange(e.target.value)} aria-label="Date range">
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="all">All time</option>
            </Select>
            <Select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              aria-label="Traffic source filter"
            >
              {SOURCE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt === "all" ? "All Sources" : opt}
                </option>
              ))}
            </Select>
            <Badge variant="outline">Ad Spend / ROAS not integrated</Badge>
          </div>
        }
      />

      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Sessions" value={summary?.totalSessions ?? 0} loading={loading} />
        <KpiCard label="Visitors" value={summary?.totalVisitors ?? 0} loading={loading} />
        <KpiCard label="Payment Attempts" value={summary?.paymentAttempts ?? 0} loading={loading} />
        <KpiCard
          label="Successful Payments"
          value={summary?.successfulPayments ?? 0}
          highlight
          loading={loading}
        />
        <KpiCard
          label="Payment Conversion Rate"
          value={`${summary?.paymentConversionRate ?? 0}%`}
          highlight
          loading={loading}
        />
        <KpiCard
          label="Verified Revenue"
          value={`₹${(summary?.verifiedRevenue ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          highlight
          loading={loading}
        />
        <KpiCard
          label="Failed Payment Rate"
          value={`${summary?.failedPaymentRate ?? 0}%`}
          loading={loading}
        />
        <KpiCard
          label="Abandoned Carts"
          value={`${summary?.abandonedCarts ?? 0} (${summary?.cartAbandonmentRate ?? 0}%)`}
          loading={loading}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Sessions &amp; Verified Payments by Traffic Source</CardTitle>
          <CardDescription>
            Normalized channels (Google Ads, Meta Ads, Organic Search, Direct, Referral, WhatsApp, Email, Other, Unknown).
          </CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {loading ? (
            <LoadingSkeleton rows={5} />
          ) : bySource.length === 0 ? (
            <EmptyState
              title="No traffic source data yet"
              description="Normalized traffic channel metrics will populate this chart as sessions arrive."
              className="h-full"
            />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bySource} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="source" stroke="var(--muted-foreground)" fontSize={12} />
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
                <Bar dataKey="sessions" name="Sessions" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="successfulPayments"
                  name="Successful Payments"
                  fill="#ff7518"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Traffic Source Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : bySource.length === 0 ? (
              <EmptyState
                title="No traffic sources recorded"
                description="Channel performance will appear here once sessions are recorded."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="h-10 border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Source</th>
                      <th className="py-2 pr-3 font-medium text-right">Sessions</th>
                      <th className="py-2 pr-3 font-medium text-right">Attempts</th>
                      <th className="py-2 pr-3 font-medium text-right">Paid</th>
                      <th className="py-2 font-medium text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {bySource.map((s) => (
                      <tr key={s.source} className="h-12 hover:bg-secondary/30 transition-colors">
                        <td className="py-2.5 pr-3 font-medium whitespace-nowrap">{s.source}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">{s.sessions}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">{s.paymentAttempts}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-emerald-500">
                          {s.successfulPayments}
                        </td>
                        <td className="py-2.5 text-right tabular-nums text-primary font-medium whitespace-nowrap">
                          ₹{s.revenue.toLocaleString("en-IN")}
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
            <CardTitle>Campaign Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : byCampaign.length === 0 ? (
              <EmptyState
                title="No UTM campaigns recorded"
                description="Sessions arriving with utm_campaign parameters will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="h-10 border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Source</th>
                      <th className="py-2 pr-3 font-medium">Campaign</th>
                      <th className="py-2 pr-3 font-medium text-right">Sessions</th>
                      <th className="py-2 pr-3 font-medium text-right">Attempts</th>
                      <th className="py-2 pr-3 font-medium text-right">Paid</th>
                      <th className="py-2 font-medium text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {byCampaign.map((c) => (
                      <tr
                        key={`${c.campaign}-${c.source}-${c.medium}`}
                        className="hover:bg-secondary/30 transition-colors"
                      >
                        <td className="py-2.5 pr-3 whitespace-nowrap">{c.source}</td>
                        <td className="py-2.5 pr-3 font-medium">
                          <span className="block truncate max-w-[160px]" title={c.campaign}>
                            {c.campaign}
                          </span>
                          {c.campaignId && <CopyCampaignId id={c.campaignId} />}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">{c.sessions}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">{c.paymentAttempts}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-emerald-500">
                          {c.successfulPayments}
                        </td>
                        <td className="py-2.5 text-right tabular-nums text-primary font-medium whitespace-nowrap">
                          ₹{c.revenue.toLocaleString("en-IN")}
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
    </div>
  );
}
