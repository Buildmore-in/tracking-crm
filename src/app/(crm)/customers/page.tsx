"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, LoadingSkeleton } from "@/components/ui/states";
import { VisitorIdentity } from "@/components/visitors/visitor-identity";
import type { OrderRecord, VisitorProfile } from "@/types";

export default function CustomersPage() {
  const [customers, setCustomers] = useState<VisitorProfile[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/customers")
      .then((res) => res.json())
      .then((data) => {
        if (active) {
          setCustomers(data.customers ?? []);
          setOrders(data.orders ?? []);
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
        title="Customers & Verified Orders"
        description="Firebase-verified customer profiles and backend-synchronized BuildMore.in orders."
      />

      <Card>
        <CardHeader>
          <CardTitle>Verified Firebase Customers ({customers.length})</CardTitle>
          <CardDescription>
            Identities are linked only after server-side Firebase ID token verification.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingSkeleton rows={5} />
          ) : customers.length === 0 ? (
            <EmptyState
              title="No verified customers yet"
              description="Customers appear here after signing in on BuildMore.in with Firebase Auth."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="h-10 border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Visitor</th>
                    <th className="py-2 pr-3 font-medium">Firebase UID</th>
                    <th className="py-2 pr-3 font-medium text-right">Sessions</th>
                    <th className="py-2 pr-3 font-medium text-right">Orders</th>
                    <th className="py-2 pr-3 font-medium text-right">Revenue</th>
                    <th className="py-2 font-medium text-right">Last Seen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {customers.map((c) => (
                    <tr key={c.id} className="hover:bg-secondary/30 transition-colors">
                      <td className="py-2.5 pr-3 min-w-[240px]">
                        <VisitorIdentity
                          visitorId={c.visitor_id}
                          customerName={c.customer_name}
                          customerEmail={c.customer_email}
                          firebaseUid={c.firebase_uid}
                          compact
                        />
                      </td>
                      <td
                        className="py-2.5 pr-3 font-mono max-w-[180px] truncate"
                        title={c.firebase_uid ?? ""}
                      >
                        {c.firebase_uid}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{c.total_sessions}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{c.total_orders}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums text-primary font-medium whitespace-nowrap">
                        ₹{Number(c.total_revenue).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                        {new Date(c.last_seen_at).toLocaleString()}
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
          <CardTitle>Synchronized Orders ({orders.length})</CardTitle>
          <CardDescription>
            Deduplicated by external order ID from verified backend order webhooks.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingSkeleton rows={4} />
          ) : orders.length === 0 ? (
            <EmptyState
              title="No synchronized orders yet"
              description="Confirmed orders synced via /api/orders/sync will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="h-10 border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Order ID</th>
                    <th className="py-2 pr-3 font-medium">Visitor</th>
                    <th className="py-2 pr-3 font-medium">Customer UID</th>
                    <th className="py-2 pr-3 font-medium text-right">Value</th>
                    <th className="py-2 pr-3 font-medium">Payment</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 font-medium text-right">Confirmed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {orders.map((o) => (
                    <tr key={o.id} className="hover:bg-secondary/30 transition-colors">
                      <td
                        className="py-2.5 pr-3 font-mono max-w-[150px] truncate"
                        title={o.external_order_id}
                      >
                        {o.external_order_id}
                      </td>
                      <td className="py-2.5 pr-3 min-w-[220px]">
                        {o.visitor_id ? (
                          <VisitorIdentity visitorId={o.visitor_id} compact />
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td
                        className="py-2.5 pr-3 font-mono text-muted-foreground max-w-[150px] truncate"
                        title={o.customer_id ?? ""}
                      >
                        {o.customer_id ?? "—"}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums text-primary font-medium whitespace-nowrap">
                        ₹{Number(o.order_value).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <Badge variant={o.payment_status === "paid" ? "success" : "warning"}>
                          {o.payment_status}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">{o.order_status}</td>
                      <td className="py-2.5 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                        {new Date(o.confirmed_at).toLocaleString()}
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
