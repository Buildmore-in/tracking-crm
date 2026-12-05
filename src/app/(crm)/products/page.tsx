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
import { cleanText } from "@/lib/analytics/formatting";

interface ProductStat {
  product_id: string;
  product_name: string;
  category: string;
  brand: string;
  views: number;
  adds: number;
  removes: number;
  purchases: number;
}

interface ProductAnalyticsData {
  mostViewed: ProductStat[];
  mostAdded: ProductStat[];
  mostRemoved: ProductStat[];
  highViewLowAdd: ProductStat[];
  highAddLowPurchase: ProductStat[];
  mostSearched: Array<{ term: string; count: number; zeroResults: number }>;
  zeroResultSearches: Array<{ term: string; count: number; zeroResults: number }>;
  brandComparison: Array<{ brand: string; views: number; adds: number }>;
  categoryComparison: Array<{ category: string; views: number; adds: number }>;
}

export default function ProductsPage() {
  const [data, setData] = useState<ProductAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/analytics/products")
      .then((res) => res.json())
      .then((json) => {
        if (active) setData(json);
      })
      .catch(() => {
        if (active) setData(null);
      })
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
        title="Product Analytics"
        description="Views, searches, cart additions/removals, category & brand performance across BuildMore.in."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Category Comparison</CardTitle>
            <CardDescription>Cement, Steel, Plywood, Tiles, Paints, Plumbing &amp; more.</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : !data?.categoryComparison?.length ? (
              <EmptyState
                title="No category data yet"
                description="Category views and add-to-cart events will populate this chart."
                className="h-full"
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.categoryComparison}
                  margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="category" stroke="var(--muted-foreground)" fontSize={12} />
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
                  <Bar dataKey="views" name="Views" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="adds" name="Add to Cart" fill="#ff7518" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Brand Comparison</CardTitle>
            <CardDescription>Top construction material brands by engagement.</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : !data?.brandComparison?.length ? (
              <EmptyState
                title="No brand data yet"
                description="Brand-level views and cart additions will appear here."
                className="h-full"
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.brandComparison}
                  margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="brand" stroke="var(--muted-foreground)" fontSize={12} />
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
                  <Bar dataKey="views" name="Views" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="adds" name="Add to Cart" fill="#ff7518" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Most Viewed &amp; Added Products</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : !data?.mostViewed?.length ? (
              <EmptyState
                title="No product events recorded"
                description="Product views, cart additions, and purchases will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="h-10 border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Product</th>
                      <th className="py-2 pr-3 font-medium">Category</th>
                      <th className="py-2 pr-3 font-medium text-right">Views</th>
                      <th className="py-2 pr-3 font-medium text-right">Added</th>
                      <th className="py-2 pr-3 font-medium text-right">Removed</th>
                      <th className="py-2 font-medium text-right">Purchased</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.mostViewed.map((p) => {
                      const cleanName = cleanText(p.product_name);
                      const cleanCat = cleanText(p.category);
                      return (
                      <tr key={p.product_id} className="h-12 hover:bg-secondary/30 transition-colors">
                        <td className="py-2.5 pr-3 font-medium max-w-[180px] truncate" title={cleanName}>
                          {cleanName}
                        </td>
                        <td className="py-2.5 pr-3 text-muted-foreground whitespace-nowrap">
                          {cleanCat}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">{p.views}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-primary">{p.adds}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-amber-400">
                          {p.removes}
                        </td>
                        <td className="py-2.5 text-right tabular-nums text-emerald-400">
                          {p.purchases}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Search Terms &amp; Zero-Result Queries</CardTitle>
            <CardDescription>Identify unmet construction material demand.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : !data?.mostSearched?.length ? (
              <EmptyState
                title="No search events recorded"
                description="Site search queries and zero-result terms will appear here."
              />
            ) : (
              <div className="space-y-2">
                {data.mostSearched.map((s) => (
                  <div
                    key={s.term}
                    className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-xs"
                  >
                    <span className="font-medium truncate">{s.term}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="outline" className="tabular-nums">
                        {s.count} searches
                      </Badge>
                      {s.zeroResults > 0 && (
                        <Badge variant="destructive" className="tabular-nums">
                          {s.zeroResults} zero-result
                        </Badge>
                      )}
                    </div>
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
