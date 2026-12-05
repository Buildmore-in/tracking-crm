"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, LoadingSkeleton } from "@/components/ui/states";
import { VisitorIdentity } from "@/components/visitors/visitor-identity";
import { formatEventLabel, formatPageLabel } from "@/lib/analytics/formatting";
import type { LiveVisitorRow } from "@/components/visitors/visitor-detail-drawer";

export default function SessionsPage() {
  const [sessions, setSessions] = useState<LiveVisitorRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/visitors?filter=all&limit=150")
      .then((res) => res.json())
      .then((data) => {
        if (active) setSessions(data.visitors ?? []);
      })
      .catch(() => {
        if (active) setSessions([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = sessions.filter((s) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.session_id.toLowerCase().includes(q) ||
      s.visitor_id.toLowerCase().includes(q) ||
      (s.current_page ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sessions"
        description="Session-level entry/exit pages, device info, and direct links to journey & replay."
        actions={
          <Input
            type="search"
            placeholder="Filter session ID, visitor, page..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-64"
          />
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Recorded Sessions ({filtered.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingSkeleton rows={6} />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No sessions recorded"
              description="Active and historical storefront sessions will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="h-10 border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Session ID</th>
                    <th className="py-2 pr-3 font-medium">Visitor</th>
                    <th className="py-2 pr-3 font-medium">Current Page</th>
                    <th className="py-2 pr-3 font-medium">Browser / OS</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((s) => (
                    <tr key={s.session_id} className="h-12 hover:bg-secondary/30 transition-colors">
                      <td className="py-2.5 pr-3 font-mono max-w-[150px] truncate" title={s.session_id}>
                        {s.session_id}
                      </td>
                      <td className="py-2.5 pr-3 min-w-[240px]">
                        <VisitorIdentity
                          visitorId={s.visitor_id}
                          customerName={s.customer_name}
                          customerEmail={s.customer_email}
                          customerPhone={s.customer_phone}
                          firebaseUid={s.firebase_uid}
                          compact
                        />
                      </td>
                      <td
                        className="py-2.5 pr-3 max-w-[240px] truncate"
                        title={formatPageLabel(s.current_page)}
                      >
                        <div className="font-medium text-foreground truncate">
                          {formatPageLabel(s.current_page)}
                        </div>
                        {s.current_activity && (
                          <div className="text-[11px] text-muted-foreground truncate">
                            {formatEventLabel(s.current_activity, { pageUrl: s.current_page })}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        {s.browser ?? "—"} / {s.operating_system ?? "—"}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <Badge variant={s.converted ? "success" : "outline"}>
                          {s.journey_status}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <Link href={`/journeys?sessionId=${encodeURIComponent(s.session_id)}`}>
                          <Button size="sm" variant="outline">
                            Inspect Journey
                          </Button>
                        </Link>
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
