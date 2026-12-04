"use client";

import React, { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, Shield } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import type { SessionReplayEvent } from "@/types";

interface SessionSummary {
  session_id: string;
  visitor_id: string;
  current_page: string | null;
  started_at: string;
}

export default function ReplayPage() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [replayEvents, setReplayEvents] = useState<SessionReplayEvent[]>([]);
  const [heatmapEvents, setHeatmapEvents] = useState<SessionReplayEvent[]>([]);
  const [pages, setPages] = useState<string[]>([]);
  const [selectedPage, setSelectedPage] = useState("");
  const [playIndex, setPlayIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    fetch("/api/replay")
      .then((res) => res.json())
      .then((data) => {
        const sess: SessionSummary[] = data.sessions ?? [];
        setSessions(sess);
        setHeatmapEvents(data.heatmapEvents ?? []);
        setPages(data.pages ?? []);
        if (sess.length > 0) setSelectedSessionId(sess[0].session_id);
        if (data.pages?.length > 0) setSelectedPage(data.pages[0]);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedSessionId) return;
    fetch(`/api/replay?sessionId=${encodeURIComponent(selectedSessionId)}`)
      .then((res) => res.json())
      .then((data) => {
        const list: SessionReplayEvent[] = data.events ?? [];
        setReplayEvents(list);
        setPlayIndex(0);
        setPlaying(false);
      })
      .catch(() => setReplayEvents([]));
  }, [selectedSessionId]);

  useEffect(() => {
    if (!playing || replayEvents.length === 0) return;
    const intervalMs = Math.max(150, Math.round(800 / speed));
    const timer = setInterval(() => {
      setPlayIndex((prev) => {
        if (prev >= replayEvents.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [playing, speed, replayEvents.length]);

  const currentEvent = replayEvents[playIndex] ?? null;
  const pageClicks = heatmapEvents.filter(
    (e) => e.event_type === "click" && (!selectedPage || e.page_url === selectedPage)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Session Replay & Heatmaps"
        description="Privacy-safe interaction replay, click heatmaps, and scroll depth tracking."
        actions={
          <Badge variant="success" className="gap-1.5">
            <Shield className="h-3.5 w-3.5" />
            Sensitive Inputs Masked
          </Badge>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle>Interaction Replay Player</CardTitle>
              <Select
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                aria-label="Select replay session"
                className="w-full sm:w-56 text-xs"
              >
                {sessions.length === 0 && <option value="">No sessions</option>}
                {sessions.map((s) => (
                  <option key={s.session_id} value={s.session_id}>
                    {s.session_id}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                aria-label="Restart replay"
                onClick={() => {
                  setPlayIndex(0);
                  setPlaying(true);
                }}
                disabled={replayEvents.length === 0}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                onClick={() => setPlaying((p) => !p)}
                disabled={replayEvents.length === 0}
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? "Pause" : "Play"}
              </Button>
              {[0.5, 1, 2, 4].map((spd) => (
                <Button
                  key={spd}
                  size="sm"
                  variant={speed === spd ? "default" : "outline"}
                  onClick={() => setSpeed(spd)}
                >
                  {spd}x
                </Button>
              ))}
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="relative h-72 w-full rounded-lg border border-border bg-muted/40 overflow-hidden">
              {currentEvent ? (
                <>
                  <div className="border-b border-border bg-card px-3 py-1.5 text-xs font-mono text-muted-foreground flex justify-between gap-2">
                    <span className="truncate">{currentEvent.page_url}</span>
                    <span className="tabular-nums shrink-0">
                      {playIndex + 1} / {replayEvents.length}
                    </span>
                  </div>
                  {currentEvent.x !== null && currentEvent.y !== null && (
                    <div
                      className="absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-primary/30 animate-ping"
                      style={{
                        left: `${Math.min(
                          95,
                          Math.max(
                            5,
                            (Number(currentEvent.x) /
                              Math.max(Number(currentEvent.viewport_width || 1280), 1)) *
                              100
                          )
                        )}%`,
                        top: `${Math.min(
                          90,
                          Math.max(
                            15,
                            (Number(currentEvent.y) /
                              Math.max(Number(currentEvent.viewport_height || 800), 1)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  )}
                  <div className="absolute bottom-3 left-3 right-3 rounded border border-border bg-card/90 p-2.5 text-xs">
                    <span className="font-semibold text-primary">{currentEvent.event_type}</span>
                    {currentEvent.target_selector && (
                      <span className="ml-2 font-mono text-muted-foreground">
                        {currentEvent.target_selector}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <EmptyState
                  title="No replay events"
                  description="Select a session with recorded clicks or scroll interactions."
                  className="h-full border-0"
                />
              )}
            </div>

            {replayEvents.length > 0 && (
              <input
                type="range"
                aria-label="Replay timeline scrubber"
                min={0}
                max={replayEvents.length - 1}
                value={playIndex}
                onChange={(e) => setPlayIndex(Number(e.target.value))}
                className="w-full accent-[#ff7518]"
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Click Heatmap</CardTitle>
              <CardDescription>Aggregated click coordinates across viewport.</CardDescription>
            </div>
            <Select
              value={selectedPage}
              onChange={(e) => setSelectedPage(e.target.value)}
              aria-label="Select page for heatmap"
              className="w-full sm:w-56 text-xs"
            >
              {pages.length === 0 && <option value="">All pages</option>}
              {pages.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          </CardHeader>

          <CardContent>
            <div className="relative h-72 w-full rounded-lg border border-border bg-muted/40 overflow-hidden">
              {pageClicks.length === 0 ? (
                <EmptyState
                  title="No click coordinates recorded"
                  description="Click heatmap data will appear once visitors interact with this page."
                  className="h-full border-0"
                />
              ) : (
                pageClicks.map((click, idx) => {
                  const leftPct = Math.min(
                    96,
                    Math.max(
                      4,
                      (Number(click.x || 0) / Math.max(Number(click.viewport_width || 1280), 1)) *
                        100
                    )
                  );
                  const topPct = Math.min(
                    96,
                    Math.max(
                      4,
                      (Number(click.y || 0) / Math.max(Number(click.viewport_height || 800), 1)) *
                        100
                    )
                  );
                  return (
                    <div
                      key={`${click.occurred_at}-${idx}`}
                      className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/45 blur-[1px]"
                      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    />
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
