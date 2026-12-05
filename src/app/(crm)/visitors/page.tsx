"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, LoadingSkeleton } from "@/components/ui/states";
import { VisitorIdentity } from "@/components/visitors/visitor-identity";
import { formatSourceLabel } from "@/lib/analytics/formatting";
import {
  VisitorDetailDrawer,
  type LiveVisitorRow,
} from "@/components/visitors/visitor-detail-drawer";

export default function VisitorsPage() {
  const [visitors, setVisitors] = useState<LiveVisitorRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<LiveVisitorRow | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/visitors?filter=all&limit=100")
      .then((res) => res.json())
      .then((data) => {
        if (active) setVisitors(data.visitors ?? []);
      })
      .catch(() => {
        if (active) setVisitors([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = visitors.filter((v) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      v.visitor_id.toLowerCase().includes(q) ||
      (v.customer_name ?? "").toLowerCase().includes(q) ||
      (v.source ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Visitors"
        description="All tracked anonymous and Firebase-authenticated BuildMore.in visitors."
        actions={
          <Input
            type="search"
            placeholder="Filter by visitor ID, name, source..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-64"
          />
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Visitor Profiles ({filtered.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingSkeleton rows={6} />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No visitor profiles found"
              description="Visitor profiles appear automatically as traffic arrives on BuildMore.in."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="h-10 border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Visitor</th>
                    <th className="py-2 pr-3 font-medium">Device</th>
                    <th className="py-2 pr-3 font-medium w-[220px] min-w-[220px] max-w-[220px]">
                      Source
                    </th>
                    <th className="py-2 pr-3 font-medium">Journey</th>
                    <th className="py-2 pr-3 font-medium text-right">Cart Value</th>
                    <th className="py-2 font-medium text-right">Last Seen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((v) => (
                    <tr
                      key={v.session_id}
                      onClick={() => setSelected(v)}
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
                      <td className="py-2.5 pr-3 whitespace-nowrap">{v.device_type ?? "desktop"}</td>
                      <td
                        className="py-2.5 pr-3 whitespace-nowrap w-[220px] min-w-[220px] max-w-[220px] truncate"
                        title={v.source ?? "direct"}
                      >
                        {formatSourceLabel(v.source)}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <Badge variant={v.converted ? "success" : "outline"}>
                          {v.journey_status}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums text-primary font-medium whitespace-nowrap">
                        ₹{v.cart_value.toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                        {new Date(v.last_activity_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <VisitorDetailDrawer visitor={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
