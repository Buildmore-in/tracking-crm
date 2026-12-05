"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingSkeleton } from "@/components/ui/states";
import { VisitorIdentity } from "@/components/visitors/visitor-identity";
import { cleanText, formatEventLabel, formatPageLabel } from "@/lib/analytics/formatting";
import type { BehaviourEvent } from "@/types";

export interface LiveVisitorRow {
  id: string;
  visitor_id: string;
  session_id: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  firebase_uid: string | null;
  started_at: string;
  last_activity_at: string;
  current_page: string | null;
  current_activity: string | null;
  device_type: string | null;
  browser: string | null;
  operating_system: string | null;
  source: string | null;
  medium: string | null;
  campaign: string | null;
  cart_value: number;
  cart_item_count: number;
  cart_status: string | null;
  checkout_step: string | null;
  checkout_status: string | null;
  journey_status: string;
  converted: boolean;
}

export function VisitorDetailDrawer({
  visitor,
  onClose,
}: {
  visitor: LiveVisitorRow | null;
  onClose: () => void;
}) {
  const [events, setEvents] = useState<BehaviourEvent[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visitor) return;
    let active = true;
    async function load() {
      try {
        const res = await fetch(
          `/api/journeys?sessionId=${encodeURIComponent(visitor!.session_id)}`
        );
        const data = await res.json();
        if (active) setEvents(data.events ?? []);
      } catch {
        if (active) setEvents([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [visitor]);

  if (!visitor) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Visitor Session Profile">
      <div className="fixed inset-0 bg-black/60" onClick={onClose} />
      <div className="relative z-10 flex h-full max-h-screen w-full max-w-lg flex-col border-l border-border bg-sidebar shadow-2xl">
        <div className="flex items-start justify-between border-b border-border px-5 py-4 shrink-0">
          <div className="min-w-0 pr-3 space-y-1">
            <h2 className="text-base font-semibold">Visitor Session Profile</h2>
            <VisitorIdentity
              visitorId={visitor.visitor_id}
              customerName={visitor.customer_name}
              customerEmail={visitor.customer_email}
              customerPhone={visitor.customer_phone}
              firebaseUid={visitor.firebase_uid}
              compact
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-muted-foreground">Account Status</p>
              <p className="mt-1 font-medium text-foreground truncate">
                {visitor.customer_name ||
                  (visitor.firebase_uid ? "Verified Customer" : visitor.visitor_id)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-muted-foreground">Journey Status</p>
              <div className="mt-1">
                <Badge variant={visitor.converted ? "success" : "default"}>
                  {visitor.journey_status}
                </Badge>
              </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-muted-foreground">Device &amp; Browser</p>
              <p className="mt-1 font-medium truncate">
                {visitor.device_type ?? "unknown"} · {visitor.browser ?? "unknown"}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-muted-foreground">Traffic Source</p>
              <p className="mt-1 font-medium truncate">
                {visitor.source ?? "direct"} / {visitor.medium ?? "none"}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-muted-foreground">Cart Value</p>
              <p className="mt-1 font-medium text-primary tabular-nums">
                ₹{visitor.cart_value.toLocaleString("en-IN")} ({visitor.cart_item_count} items)
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-muted-foreground">Checkout Step</p>
              <p className="mt-1 font-medium truncate">{visitor.checkout_step ?? "Not started"}</p>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Session Timeline ({events.length})</h3>

            {loading ? (
              <LoadingSkeleton rows={4} />
            ) : events.length === 0 ? (
              <EmptyState
                title="No events recorded"
                description="No behaviour events have been persisted for this session yet."
              />
            ) : (
              <div className="space-y-2">
                {events.map((evt) => (
                  <div
                    key={evt.event_id}
                    className="rounded-lg border border-border bg-card p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-primary truncate">
                        {formatEventLabel(evt.event_name, {
                          pageUrl: evt.page_url,
                          pageTitle: evt.page_title,
                          productName: evt.product_name,
                          category: evt.category,
                        })}
                      </span>
                      <span className="text-muted-foreground tabular-nums shrink-0">
                        {new Date(evt.occurred_at).toLocaleTimeString()}
                      </span>
                    </div>
                    {evt.page_url && (
                      <p className="text-muted-foreground truncate">
                        {formatPageLabel(evt.page_url, {
                          pageTitle: evt.page_title,
                          productName: evt.product_name,
                          category: evt.category,
                        })}
                      </p>
                    )}
                    {evt.product_name && (
                      <p className="text-foreground">
                        {cleanText(evt.product_name)} {evt.quantity ? `× ${evt.quantity}` : ""}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border bg-sidebar px-5 py-3 shrink-0">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
          <Link href={`/journeys?sessionId=${encodeURIComponent(visitor.session_id)}`}>
            <Button size="sm" className="gap-1.5">
              Open Full Journey <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
