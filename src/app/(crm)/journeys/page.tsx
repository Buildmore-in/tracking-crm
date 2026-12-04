"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, LoadingSkeleton } from "@/components/ui/states";
import { PageFlowDiagram, type PageTransition } from "@/components/journeys/page-flow-diagram";
import type { BehaviourEvent, CustomerJourney } from "@/types";

interface JourneyEventWithNext extends BehaviourEvent {
  next_page?: string | null;
}

function JourneysContent() {
  const searchParams = useSearchParams();
  const initialSessionId = searchParams.get("sessionId") ?? "";

  const [journeys, setJourneys] = useState<CustomerJourney[]>([]);
  const [transitions, setTransitions] = useState<PageTransition[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState(initialSessionId);
  const [events, setEvents] = useState<JourneyEventWithNext[]>([]);
  const [replayIndex, setReplayIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/journeys")
      .then((res) => res.json())
      .then((data) => {
        const list: CustomerJourney[] = data.journeys ?? [];
        setJourneys(list);
        setTransitions(data.transitions ?? []);
        if (!initialSessionId && list.length > 0) {
          setSelectedSessionId(list[0].session_id);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [initialSessionId]);

  useEffect(() => {
    if (!selectedSessionId) return;
    fetch(`/api/journeys?sessionId=${encodeURIComponent(selectedSessionId)}`)
      .then((res) => res.json())
      .then((data) => {
        const list: JourneyEventWithNext[] = data.events ?? [];
        setEvents(list);
        setReplayIndex(list.length > 0 ? list.length - 1 : 0);
        setPlaying(false);
      })
      .catch(() => setEvents([]));
  }, [selectedSessionId]);

  useEffect(() => {
    if (!playing || events.length === 0) return;
    const timer = setInterval(() => {
      setReplayIndex((prev) => {
        if (prev >= events.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 900);
    return () => clearInterval(timer);
  }, [playing, events.length]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Journeys"
        description="Chronological session timelines, interactive page-flow transitions, and event replay."
        actions={
          <Select
            value={selectedSessionId}
            onChange={(e) => setSelectedSessionId(e.target.value)}
            aria-label="Select session"
            className="w-full sm:w-80"
          >
            {journeys.length === 0 && <option value="">No recorded sessions</option>}
            {journeys.map((j) => (
              <option key={j.session_id} value={j.session_id}>
                {j.session_id} ({j.journey_status} · {j.total_events} events)
              </option>
            ))}
          </Select>
        }
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Chronological Event Timeline</CardTitle>
              <CardDescription>
                Only verified recorded events are shown. Step through or replay the session.
              </CardDescription>
            </div>
            {events.length > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  aria-label="Reset timeline"
                  onClick={() => {
                    setReplayIndex(0);
                    setPlaying(true);
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="default"
                  onClick={() => {
                    if (!playing && replayIndex >= events.length - 1) {
                      setReplayIndex(0);
                    }
                    setPlaying((p) => !p);
                  }}
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {playing ? "Pause" : "Replay"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  aria-label="Next event"
                  onClick={() =>
                    setReplayIndex((prev) => Math.min(events.length - 1, prev + 1))
                  }
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </CardHeader>

          <CardContent>
            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : events.length === 0 ? (
              <EmptyState
                title="No events recorded"
                description="Select a recorded session to inspect its chronological event timeline."
              />
            ) : (
              <div className="space-y-3">
                {events.slice(0, replayIndex + 1).map((evt, idx) => (
                  <div
                    key={evt.event_id}
                    className={`rounded-lg border p-3 text-xs space-y-1.5 ${
                      idx === replayIndex
                        ? "border-primary bg-primary/10"
                        : "border-border bg-muted/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge variant="default">{evt.event_name}</Badge>
                        {evt.product_name && (
                          <span className="font-medium text-foreground truncate">
                            {evt.product_name}
                            {evt.quantity ? ` × ${evt.quantity}` : ""}
                          </span>
                        )}
                      </div>
                      <span className="text-muted-foreground tabular-nums shrink-0">
                        {new Date(evt.occurred_at).toLocaleString()}
                      </span>
                    </div>

                    <div className="grid gap-1 sm:grid-cols-3 text-muted-foreground">
                      <div className="truncate" title={evt.page_url ?? ""}>
                        <span className="font-medium text-foreground">Page:</span> {evt.page_url ?? "—"}
                      </div>
                      <div className="truncate" title={evt.previous_page ?? ""}>
                        <span className="font-medium text-foreground">Prev:</span> {evt.previous_page ?? "—"}
                      </div>
                      <div className="truncate" title={evt.next_page ?? ""}>
                        <span className="font-medium text-foreground">Next:</span> {evt.next_page ?? "—"}
                      </div>
                    </div>

                    {evt.value !== null && evt.value !== undefined && (
                      <p className="text-primary font-medium tabular-nums">
                        Value: ₹{Number(evt.value).toLocaleString("en-IN")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Recorded Page-Flow Paths</CardTitle>
            <CardDescription>
              Aggregated navigation &amp; exit transitions across sessions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PageFlowDiagram transitions={transitions} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function JourneysPage() {
  return (
    <Suspense fallback={<LoadingSkeleton rows={6} />}>
      <JourneysContent />
    </Suspense>
  );
}
