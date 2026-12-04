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
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, LoadingSkeleton } from "@/components/ui/states";

interface SourceMetric {
  source: string;
  sessions: number;
  conversions: number;
  revenue: number;
  abandonedCarts: number;
}

interface CampaignMetric {
  campaign: string;
  source: string;
  medium: string;
  sessions: number;
  conversions: number;
  revenue: number;
}

export default function CampaignsPage() {
  const [bySource, setBySource] = useState<SourceMetric[]>([]);
  const [byCampaign, setByCampaign] = useState<CampaignMetric[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/analytics/campaigns")
      .then((res) => res.json())
      .then((data) => {
        if (active) {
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
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campaign & Marketing Analytics"
        description="UTM source, medium, campaign attribution, conversions, and cart abandonment."
        actions={<Badge variant="outline">Ad Spend / ROAS not integrated</Badge>}
      />

      <Card>
        <CardHeader>
          <CardTitle>Sessions &amp; Conversions by Traffic Source</CardTitle>
          <CardDescription>
            Google Ads, Meta Ads, Organic Search, Direct, and Referral traffic.
          </CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {loading ? (
            <LoadingSkeleton rows={5} />
          ) : bySource.length === 0 ? (
            <EmptyState
              title="No traffic source data yet"
              description="Session UTM parameters and referrer attribution will populate this chart."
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
                <Bar dataKey="conversions" name="Converted" fill="#ff7518" radius={[4, 4, 0, 0]} />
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
                description="Direct, organic, referral, and paid source metrics will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="h-10 border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Source</th>
                      <th className="py-2 pr-3 font-medium text-right">Sessions</th>
                      <th className="py-2 pr-3 font-medium text-right">Converted</th>
                      <th className="py-2 pr-3 font-medium text-right">Abandoned Carts</th>
                      <th className="py-2 font-medium text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {bySource.map((s) => (
                      <tr key={s.source} className="h-12 hover:bg-secondary/30 transition-colors">
                        <td className="py-2.5 pr-3 font-medium whitespace-nowrap">{s.source}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">{s.sessions}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-emerald-400">
                          {s.conversions}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-amber-400">
                          {s.abandonedCarts}
                        </td>
                        <td className="py-2.5 text-right tabular-nums text-primary whitespace-nowrap">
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
            <CardTitle>UTM Campaigns</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : byCampaign.length === 0 ? (
              <EmptyState
                title="No UTM campaigns recorded"
                description="Sessions arriving with ?utm_campaign=... will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="h-10 border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Campaign</th>
                      <th className="py-2 pr-3 font-medium">Source / Medium</th>
                      <th className="py-2 pr-3 font-medium text-right">Sessions</th>
                      <th className="py-2 font-medium text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {byCampaign.map((c) => (
                      <tr
                        key={`${c.campaign}-${c.source}`}
                        className="h-12 hover:bg-secondary/30 transition-colors"
                      >
                        <td className="py-2.5 pr-3 font-medium max-w-[160px] truncate" title={c.campaign}>
                          {c.campaign}
                        </td>
                        <td className="py-2.5 pr-3 text-muted-foreground whitespace-nowrap">
                          {c.source} / {c.medium}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">{c.sessions}</td>
                        <td className="py-2.5 text-right tabular-nums text-primary whitespace-nowrap">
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
