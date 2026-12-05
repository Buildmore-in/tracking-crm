"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  Eye,
  EyeOff,
  Monitor,
  MousePointerClick,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Smartphone,
  Tablet,
  Users,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/ui/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { EmptyState, LoadingSkeleton } from "@/components/ui/states";
import { VisitorIdentity } from "@/components/visitors/visitor-identity";
import type { SessionReplayEvent } from "@/types";

interface SessionSummary {
  session_id: string;
  visitor_id: string;
  current_page: string | null;
  device_type: string | null;
  started_at: string;
}

interface ClickEventRow {
  visitor_id: string;
  session_id: string;
  page_url: string;
  x: number | null;
  y: number | null;
  viewport_width: number | null;
  viewport_height: number | null;
  target_selector: string | null;
  occurred_at: string;
}

interface InteractionSummary {
  totalClicks: number;
  uniqueVisitors: number;
  mostClickedElement: string;
  mostClickedPage: string;
  totalSessions: number;
}

const BUILDMORE_ORIGIN = "https://www.buildmore.in";

export default function ReplayAndPreviewPage() {
  const [activeTab, setActiveTab] = useState<"preview" | "replay">("preview");

  // Website Preview & Interactions state
  const [pages, setPages] = useState<string[]>([]);
  const [selectedPage, setSelectedPage] = useState<string>("");
  const [range, setRange] = useState<string>("30d");
  const [device, setDevice] = useState<string>("all");
  const [filterSessionId, setFilterSessionId] = useState<string>("");
  const [viewportMode, setViewportMode] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [showOverlay, setShowOverlay] = useState<boolean>(true);
  const [clickEvents, setClickEvents] = useState<ClickEventRow[]>([]);
  const [elementBreakdown, setElementBreakdown] = useState<Array<{ selector: string; count: number }>>(
    []
  );
  const [summary, setSummary] = useState<InteractionSummary | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(true);

  // Session Replay state
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [replaySessionId, setReplaySessionId] = useState<string>("");
  const [replayEvents, setReplayEvents] = useState<SessionReplayEvent[]>([]);
  const [playIndex, setPlayIndex] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ mode: "interactions", range, device });
    if (selectedPage) params.set("pageUrl", selectedPage);
    if (filterSessionId) params.set("sessionId", filterSessionId);

    fetch(`/api/replay?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const pageList: string[] = data.pages ?? [];
        const sessList: SessionSummary[] = data.sessions ?? [];
        setPages(pageList);
        setSessions(sessList);
        setClickEvents(data.clickEvents ?? []);
        setElementBreakdown(data.elementBreakdown ?? []);
        setSummary(data.interactionSummary ?? null);

        if (!selectedPage && pageList.length > 0) {
          setSelectedPage(pageList[0]);
        }
        if (!replaySessionId && sessList.length > 0) {
          setReplaySessionId(sessList[0].session_id);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingPreview(false);
      });

    return () => {
      active = false;
    };
  }, [selectedPage, range, device, filterSessionId, replaySessionId]);

  useEffect(() => {
    if (!replaySessionId) return;
    fetch(`/api/replay?sessionId=${encodeURIComponent(replaySessionId)}`)
      .then((res) => res.json())
      .then((data) => {
        setReplayEvents(data.events ?? []);
        setPlayIndex(0);
        setPlaying(false);
      })
      .catch(() => setReplayEvents([]));
  }, [replaySessionId]);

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

  const currentReplayEvent = replayEvents[playIndex] ?? null;
  const selectedReplaySession = sessions.find((s) => s.session_id === replaySessionId) ?? null;

  const targetPath = selectedPage || "/";
  const livePageUrl = targetPath.startsWith("http")
    ? targetPath
    : `${BUILDMORE_ORIGIN}${targetPath.startsWith("/") ? "" : "/"}${targetPath}`;

  const previewWidthClass =
    viewportMode === "mobile"
      ? "max-w-[390px]"
      : viewportMode === "tablet"
        ? "max-w-[768px]"
        : "max-w-full";

  const maxElementCount = Math.max(...elementBreakdown.map((e) => e.count), 1);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Website Preview & Session Replay"
        description="Inspect tracked BuildMore.in pages, click interaction overlays, and privacy-safe session replay."
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={activeTab === "preview" ? "default" : "outline"}
              onClick={() => setActiveTab("preview")}
            >
              Website Preview &amp; Interactions
            </Button>
            <Button
              size="sm"
              variant={activeTab === "replay" ? "default" : "outline"}
              onClick={() => setActiveTab("replay")}
            >
              Session Replay
            </Button>
          </div>
        }
      />

      {activeTab === "preview" ? (
        <div className="space-y-6">
          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
            <KpiCard
              label="Total Clicks"
              value={summary?.totalClicks ?? 0}
              icon={MousePointerClick}
              highlight
              loading={loadingPreview}
            />
            <KpiCard
              label="Unique Visitors"
              value={summary?.uniqueVisitors ?? 0}
              icon={Users}
              loading={loadingPreview}
            />
            <KpiCard
              label="Most Clicked Element"
              value={summary?.mostClickedElement ?? "—"}
              loading={loadingPreview}
            />
            <KpiCard
              label="Most Clicked Page"
              value={summary?.mostClickedPage ?? "—"}
              loading={loadingPreview}
            />
            <KpiCard
              label="Total Sessions"
              value={summary?.totalSessions ?? 0}
              loading={loadingPreview}
            />
          </div>

          <Card>
            <CardHeader className="space-y-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <CardTitle>Website Preview &amp; Interactions</CardTitle>
                  <CardDescription>
                    Select any tracked BuildMore.in page URL and inspect recorded click interactions.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={viewportMode === "desktop" ? "default" : "outline"}
                    onClick={() => setViewportMode("desktop")}
                    className="gap-1.5"
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    Desktop
                  </Button>
                  <Button
                    size="sm"
                    variant={viewportMode === "tablet" ? "default" : "outline"}
                    onClick={() => setViewportMode("tablet")}
                    className="gap-1.5"
                  >
                    <Tablet className="h-3.5 w-3.5" />
                    Tablet
                  </Button>
                  <Button
                    size="sm"
                    variant={viewportMode === "mobile" ? "default" : "outline"}
                    onClick={() => setViewportMode("mobile")}
                    className="gap-1.5"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    Mobile
                  </Button>
                  <Button
                    size="sm"
                    variant={showOverlay ? "default" : "outline"}
                    onClick={() => setShowOverlay((v) => !v)}
                    className="gap-1.5"
                  >
                    {showOverlay ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    {showOverlay ? "Overlay On" : "Overlay Off"}
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Select
                  value={selectedPage}
                  onChange={(e) => setSelectedPage(e.target.value)}
                  aria-label="Tracked Page URL"
                >
                  <option value="">All Tracked Pages</option>
                  {pages.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </Select>

                <Select value={range} onChange={(e) => setRange(e.target.value)} aria-label="Date range">
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                  <option value="90d">Last 90 days</option>
                  <option value="all">All time</option>
                </Select>

                <Select
                  value={device}
                  onChange={(e) => setDevice(e.target.value)}
                  aria-label="Device filter"
                >
                  <option value="all">All Devices</option>
                  <option value="desktop">Desktop</option>
                  <option value="tablet">Tablet</option>
                  <option value="mobile">Mobile</option>
                </Select>

                <Select
                  value={filterSessionId}
                  onChange={(e) => setFilterSessionId(e.target.value)}
                  aria-label="Session filter"
                >
                  <option value="">All Sessions</option>
                  {sessions.map((s) => (
                    <option key={s.session_id} value={s.session_id}>
                      {s.visitor_id} · {s.session_id}
                    </option>
                  ))}
                </Select>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="flex flex-col gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-medium text-foreground">
                      BuildMore.in sends <code className="font-mono">X-Frame-Options: SAMEORIGIN</code>
                    </p>
                    <p className="text-muted-foreground">
                      Cross-origin iframe embedding is blocked by BuildMore.in&apos;s security policy.
                      Open the live page directly alongside the recorded interaction overlay below.
                    </p>
                  </div>
                </div>
                <a
                  href={livePageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0"
                >
                  <Button size="sm" variant="default" className="gap-1.5">
                    Open {targetPath} <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </a>
              </div>

              <div
                className={`mx-auto w-full ${previewWidthClass} rounded-xl border border-border bg-muted/30 transition-all duration-200 overflow-hidden`}
              >
                <div className="flex items-center justify-between border-b border-border bg-card px-4 py-2 text-xs">
                  <span className="font-mono text-foreground truncate" title={livePageUrl}>
                    {livePageUrl}
                  </span>
                  <Badge variant="outline" className="capitalize shrink-0">
                    {viewportMode}
                  </Badge>
                </div>

                {loadingPreview ? (
                  <div className="p-5">
                    <LoadingSkeleton rows={5} />
                  </div>
                ) : clickEvents.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title="No click interactions recorded for this filter"
                      description="Select another tracked page or adjust date/device filters once BuildMore.in visitors interact with the page."
                    />
                  </div>
                ) : (
                  <div className="relative min-h-[360px] p-4">
                    {showOverlay && (
                      <div className="space-y-3">
                        <p className="text-xs font-medium text-muted-foreground">
                          Recorded Element Interactions ({clickEvents.length} clicks)
                        </p>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {elementBreakdown.map((el) => {
                            const intensity = Math.round((el.count / maxElementCount) * 100);
                            return (
                              <div
                                key={el.selector}
                                className="rounded-lg border border-border bg-card p-3 text-xs space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono font-medium text-foreground truncate">
                                    {el.selector}
                                  </span>
                                  <Badge
                                    variant={intensity >= 60 ? "default" : "outline"}
                                    className="tabular-nums shrink-0"
                                  >
                                    {el.count} clicks
                                  </Badge>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-primary"
                                    style={{ width: `${Math.max(8, intensity)}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {!showOverlay && (
                      <EmptyState
                        title="Interaction overlay hidden"
                        description="Toggle Overlay On above to inspect recorded element click intensity."
                      />
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <CardTitle>Session Replay Player</CardTitle>
                <Badge variant="success" className="gap-1">
                  <Shield className="h-3 w-3" />
                  Masked
                </Badge>
              </div>
              <Select
                value={replaySessionId}
                onChange={(e) => setReplaySessionId(e.target.value)}
                aria-label="Select replay session"
                className="w-full sm:w-80 text-xs"
              >
                {sessions.length === 0 && <option value="">No sessions</option>}
                {sessions.map((s) => (
                  <option key={s.session_id} value={s.session_id}>
                    {s.visitor_id} · {s.session_id}
                  </option>
                ))}
              </Select>
            </div>
            {selectedReplaySession && (
              <VisitorIdentity visitorId={selectedReplaySession.visitor_id} compact />
            )}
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
            <div className="relative h-80 w-full rounded-lg border border-border bg-muted/40 overflow-hidden">
              {currentReplayEvent ? (
                <>
                  <div className="border-b border-border bg-card px-3 py-1.5 text-xs font-mono text-muted-foreground flex justify-between gap-2">
                    <span className="truncate">{currentReplayEvent.page_url}</span>
                    <span className="tabular-nums shrink-0">
                      {playIndex + 1} / {replayEvents.length}
                    </span>
                  </div>
                  {currentReplayEvent.x !== null && currentReplayEvent.y !== null && (
                    <div
                      className="absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-primary/30 animate-ping"
                      style={{
                        left: `${Math.min(
                          95,
                          Math.max(
                            5,
                            (Number(currentReplayEvent.x) /
                              Math.max(Number(currentReplayEvent.viewport_width || 1280), 1)) *
                              100
                          )
                        )}%`,
                        top: `${Math.min(
                          90,
                          Math.max(
                            15,
                            (Number(currentReplayEvent.y) /
                              Math.max(Number(currentReplayEvent.viewport_height || 800), 1)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  )}
                  <div className="absolute bottom-3 left-3 right-3 rounded border border-border bg-card/90 p-2.5 text-xs">
                    <span className="font-semibold text-primary">{currentReplayEvent.event_type}</span>
                    {currentReplayEvent.target_selector && (
                      <span className="ml-2 font-mono text-muted-foreground">
                        {currentReplayEvent.target_selector}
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
      )}
    </div>
  );
}
