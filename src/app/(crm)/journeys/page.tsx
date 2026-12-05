"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Eye,
  Package,
  Pause,
  Play,
  RotateCcw,
  Search,
  ShoppingBag,
  ShoppingCart,
  SkipForward,
  Sparkles,
  X,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/ui/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { EmptyState, LoadingSkeleton } from "@/components/ui/states";
import { VisitorIdentity } from "@/components/visitors/visitor-identity";
import { cleanText, formatEventLabel, formatPageLabel } from "@/lib/analytics/formatting";
import type { BehaviourEvent, CustomerJourney, VisitorSession } from "@/types";

interface JourneyWithProfile extends CustomerJourney {
  customer_name?: string | null;
  customer_email?: string | null;
  firebase_uid?: string | null;
}

interface JourneyEventEnriched extends BehaviourEvent {
  next_page?: string | null;
  time_spent_seconds?: number | null;
}

interface VisitorProfileSummary {
  visitor_id: string;
  firebase_uid: string | null;
  customer_name: string | null;
  customer_email: string | null;
}

interface JourneysSummary {
  totalJourneys: number;
  convertedCount: number;
  totalRevenue: number;
  avgDuration: number;
}

const DATE_RANGE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "90d", label: "Last 90 Days" },
  { value: "custom", label: "Custom Date Range" },
  { value: "all", label: "All Time" },
];

const JOURNEY_TYPE_OPTIONS = [
  { value: "all", label: "All Journeys" },
  { value: "product_page", label: "Product Page Visits" },
  { value: "category_page", label: "Category Page Visits" },
  { value: "add_to_cart", label: "Add to Cart" },
  { value: "checkout_started", label: "Checkout Started" },
  { value: "abandoned_checkout", label: "Abandoned Checkout" },
  { value: "converted", label: "Converted Visitors" },
  { value: "logged_in", label: "Logged-in Customers" },
  { value: "anonymous", label: "Anonymous Visitors" },
];

const PAGE_FILTER_OPTIONS = [
  { value: "all", label: "All Pages" },
  { value: "home", label: "Home Page" },
  { value: "product", label: "Product Pages" },
  { value: "category", label: "Category Pages" },
  { value: "cart", label: "Cart Page" },
  { value: "checkout", label: "Checkout Page" },
];

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins}m ${rem}s` : `${rem}s`;
}

function getReadableStep(evt: JourneyEventEnriched): {
  title: string;
  subtitle: string;
  icon: React.ElementType;
} {
  const cleanPage = formatPageLabel(evt.page_url, {
    pageTitle: evt.page_title,
    productName: evt.product_name,
    category: evt.category,
  });
  const title = formatEventLabel(evt.event_name, {
    pageUrl: evt.page_url,
    pageTitle: evt.page_title,
    productName: evt.product_name,
    category: evt.category,
  });

  switch (evt.event_name) {
    case "session_started":
      return { title, subtitle: cleanPage, icon: Sparkles };
    case "page_view":
      return { title: cleanPage, subtitle: "Page Viewed", icon: Eye };
    case "category_selected":
    case "category_viewed":
      return {
        title,
        subtitle: cleanText(evt.category) || cleanPage,
        icon: Package,
      };
    case "product_viewed":
      return {
        title: cleanText(evt.product_name) || cleanPage,
        subtitle: "Product Viewed",
        icon: Package,
      };
    case "product_searched":
      return {
        title,
        subtitle: cleanText(
          String(evt.event_properties?.query ?? evt.event_properties?.search_term ?? cleanPage)
        ),
        icon: Search,
      };
    case "add_to_cart":
    case "remove_from_cart":
    case "cart_updated":
      return {
        title,
        subtitle: cleanText(evt.product_name) || cleanPage,
        icon: ShoppingCart,
      };
    case "checkout_started":
    case "checkout_step_completed":
    case "checkout_payment_submitted":
      return { title, subtitle: cleanPage, icon: CreditCard };
    case "order_confirmed":
      return { title, subtitle: cleanPage, icon: ShoppingBag };
    case "session_ended":
      return { title, subtitle: cleanPage, icon: Clock };
    default:
      return { title, subtitle: cleanPage, icon: Eye };
  }
}

function buildRecordedInsight(
  events: JourneyEventEnriched[],
  journey: JourneyWithProfile | null
): string {
  if (events.length === 0) {
    return "No recorded interactions are available for this session yet.";
  }

  const pageViews = events.filter((e) => e.event_name === "page_view").length;
  const productsViewed = new Set(
    events
      .filter((e) => e.event_name === "product_viewed" && e.product_name)
      .map((e) => e.product_name)
  ).size;
  const categories = Array.from(
    new Set(events.map((e) => e.category).filter((c): c is string => Boolean(c)))
  );
  const addedToCart = events.filter((e) => e.event_name === "add_to_cart").length;
  const checkoutStarted = events.some((e) => e.event_name === "checkout_started");
  const purchased = Boolean(journey?.converted);

  const parts: string[] = [];
  if (categories.length > 0) {
    parts.push(`explored ${categories.slice(0, 2).join(" & ")}`);
  } else if (pageViews > 0) {
    parts.push(`viewed ${pageViews} page${pageViews === 1 ? "" : "s"}`);
  }

  if (productsViewed > 0) {
    parts.push(`viewed ${productsViewed} product${productsViewed === 1 ? "" : "s"}`);
  }
  if (addedToCart > 0) {
    parts.push(`added ${addedToCart} item${addedToCart === 1 ? "" : "s"} to cart`);
  }
  if (purchased) {
    parts.push("completed a verified purchase");
  } else if (checkoutStarted) {
    parts.push("started checkout");
  }

  if (parts.length === 0) {
    return `Session recorded ${events.length} interaction${events.length === 1 ? "" : "s"}.`;
  }

  const actor = journey?.customer_name ? journey.customer_name : "Visitor";
  return `${actor} ${parts.join(", ")}.`;
}

function CopyBadge({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    try {
      navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  }

  return (
    <div className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span>{label}:</span>
      <span className="font-mono text-foreground truncate max-w-[170px]" title={value}>
        {value}
      </span>
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex h-5 items-center gap-1 rounded border border-border bg-card px-1.5 text-[10px] hover:bg-secondary hover:text-foreground"
      >
        {copied ? (
          <>
            <Check className="h-2.5 w-2.5 text-emerald-500" />
            <span className="text-emerald-500">ID copied</span>
          </>
        ) : (
          <Copy className="h-2.5 w-2.5" />
        )}
      </button>
    </div>
  );
}

function JourneysContent() {
  const searchParams = useSearchParams();
  const initialSessionId = searchParams.get("sessionId") ?? "";

  // Filter state
  const [searchInput, setSearchInput] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [dateRange, setDateRange] = useState("30d");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [journeyType, setJourneyType] = useState("all");
  const [pageFilter, setPageFilter] = useState("all");
  const [page, setPage] = useState(1);

  // List & pagination state
  const [journeys, setJourneys] = useState<JourneyWithProfile[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [availablePages, setAvailablePages] = useState<string[]>([]);
  const [filteredSummary, setFilteredSummary] = useState<JourneysSummary | null>(null);
  const [loadingList, setLoadingList] = useState(true);

  // Selected session detail state
  const [selectedSessionId, setSelectedSessionId] = useState(initialSessionId);
  const [activeJourney, setActiveJourney] = useState<JourneyWithProfile | null>(null);
  const [activeSession, setActiveSession] = useState<VisitorSession | null>(null);
  const [activeProfile, setActiveProfile] = useState<VisitorProfileSummary | null>(null);
  const [events, setEvents] = useState<JourneyEventEnriched[]>([]);
  const [replayIndex, setReplayIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadJourneys = useCallback(async () => {
    setLoadingList(true);
    try {
      const params = new URLSearchParams({
        dateRange,
        journeyType,
        pageFilter,
        page: String(page),
        pageSize: "20",
      });
      if (submittedQuery.trim()) params.set("q", submittedQuery.trim());
      if (dateRange === "custom" && startDate) params.set("startDate", startDate);
      if (dateRange === "custom" && endDate) params.set("endDate", endDate);

      const res = await fetch(`/api/journeys?${params.toString()}`);
      const data = await res.json();
      const list: JourneyWithProfile[] = data.journeys ?? [];
      setJourneys(list);
      setTotalCount(data.totalCount ?? list.length);
      setTotalPages(data.totalPages ?? 1);
      setAvailablePages(data.availablePages ?? []);
      setFilteredSummary(data.analyticsSummary ?? null);

      setSelectedSessionId((prev) => {
        if (prev && list.some((j) => j.session_id === prev)) return prev;
        if (initialSessionId && prev === initialSessionId) return prev;
        return list.length > 0 ? list[0].session_id : "";
      });
    } catch {
      setJourneys([]);
    } finally {
      setLoadingList(false);
    }
  }, [dateRange, startDate, endDate, journeyType, pageFilter, submittedQuery, page, initialSessionId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadJourneys();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadJourneys]);

  useEffect(() => {
    let active = true;
    async function loadSession() {
      if (!selectedSessionId) {
        await Promise.resolve();
        if (active) {
          setEvents([]);
          setActiveJourney(null);
        }
        return;
      }
      setLoadingDetail(true);
      try {
        const res = await fetch(
          `/api/journeys?sessionId=${encodeURIComponent(selectedSessionId)}`
        );
        const data = await res.json();
        if (!active) return;
        const list: JourneyEventEnriched[] = data.events ?? [];
        setActiveJourney(data.journey ?? null);
        setActiveSession(data.session ?? null);
        setActiveProfile(data.profile ?? null);
        setEvents(list);
        setReplayIndex(list.length > 0 ? list.length - 1 : 0);
        setPlaying(false);
      } catch {
        if (active) setEvents([]);
      } finally {
        if (active) setLoadingDetail(false);
      }
    }
    void loadSession();
    return () => {
      active = false;
    };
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

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    setSubmittedQuery(searchInput.trim());
  }

  function handleClearSearch() {
    setSearchInput("");
    setSubmittedQuery("");
    setPage(1);
  }

  function handleResetFilters() {
    setSearchInput("");
    setSubmittedQuery("");
    setDateRange("30d");
    setStartDate("");
    setEndDate("");
    setJourneyType("all");
    setPageFilter("all");
    setPage(1);
  }

  const listMatch = journeys.find((j) => j.session_id === selectedSessionId) ?? null;
  const headerJourney = activeJourney ?? listMatch;
  const customerName = activeProfile?.customer_name ?? listMatch?.customer_name ?? null;
  const customerEmail = activeProfile?.customer_email ?? listMatch?.customer_email ?? null;
  const firebaseUid = activeProfile?.firebase_uid ?? listMatch?.firebase_uid ?? null;

  const pagesViewedCount = events.filter((e) => e.event_name === "page_view").length;
  const productsViewedCount = events.filter((e) => e.event_name === "product_viewed").length;
  const addedToCartCount = events.filter((e) => e.event_name === "add_to_cart").length;
  const checkoutStarted = events.some((e) => e.event_name === "checkout_started");
  const purchased = Boolean(headerJourney?.converted);
  const rawLastPage =
    headerJourney?.exit_page ||
    activeSession?.exit_page ||
    activeSession?.current_page ||
    events[events.length - 1]?.page_url ||
    null;
  const lastPageVisited = rawLastPage ? formatPageLabel(rawLastPage) : "—";

  const insight = buildRecordedInsight(events, {
    ...(headerJourney ?? ({} as JourneyWithProfile)),
    customer_name: customerName,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Journeys"
        description="Search and filter customer journeys by Visitor ID, customer name, date range, journey type, and page."
        actions={
          <form onSubmit={handleSearchSubmit} className="flex w-full sm:w-auto items-center gap-2">
            <div className="relative flex-1 sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search Visitor ID, Session ID, or Customer..."
                aria-label="Search Visitor ID, Session ID, or Customer"
                className="pl-9 pr-8 text-xs"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <Button type="submit" size="sm" className="h-9 shrink-0">
              Search
            </Button>
          </form>
        }
      />

      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              value={dateRange}
              onChange={(e) => {
                setDateRange(e.target.value);
                setPage(1);
              }}
              aria-label="Date range filter"
            >
              {DATE_RANGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>

            <Select
              value={journeyType}
              onChange={(e) => {
                setJourneyType(e.target.value);
                setPage(1);
              }}
              aria-label="Journey type filter"
            >
              {JOURNEY_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>

            <Select
              value={pageFilter}
              onChange={(e) => {
                setPageFilter(e.target.value);
                setPage(1);
              }}
              aria-label="In-page filter"
            >
              {PAGE_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
              {availablePages.map((p) => (
                <option key={p} value={p}>
                  {formatPageLabel(p)} ({p})
                </option>
              ))}
            </Select>

            <Button type="button" variant="outline" size="sm" className="h-9" onClick={handleResetFilters}>
              Reset All Filters
            </Button>
          </div>

          {dateRange === "custom" && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground">From:</span>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Start date"
                  className="w-40"
                />
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground">To:</span>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(1);
                  }}
                  aria-label="End date"
                  className="w-40"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {filteredSummary && (
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Matching Journeys"
            value={filteredSummary.totalJourneys}
            highlight
            loading={loadingList}
          />
          <KpiCard
            label="Converted"
            value={filteredSummary.convertedCount}
            loading={loadingList}
          />
          <KpiCard
            label="Filtered Revenue"
            value={`₹${filteredSummary.totalRevenue.toLocaleString("en-IN")}`}
            highlight
            loading={loadingList}
          />
          <KpiCard
            label="Avg. Duration"
            value={formatDuration(filteredSummary.avgDuration)}
            loading={loadingList}
          />
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 py-4">
          <div>
            <CardTitle className="text-base">
              Matching Customer Journeys ({totalCount})
            </CardTitle>
            <CardDescription className="text-xs">
              Select any journey below to inspect its step-by-step flow.
            </CardDescription>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center gap-2 text-xs">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="tabular-nums text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {loadingList ? (
            <LoadingSkeleton rows={4} />
          ) : journeys.length === 0 ? (
            <EmptyState
              title="No matching visitor or session found"
              description="Try adjusting your date range, journey type, page filter, or search query."
            />
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto crm-scroll">
              {journeys.map((j) => (
                <div
                  key={j.session_id}
                  onClick={() => setSelectedSessionId(j.session_id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedSessionId(j.session_id);
                    }
                  }}
                  className={`cursor-pointer rounded-lg border p-3 transition-colors hover:bg-secondary/50 ${
                    j.session_id === selectedSessionId
                      ? "border-primary bg-primary/10"
                      : "border-border bg-muted/40"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <VisitorIdentity
                      visitorId={j.visitor_id}
                      customerName={j.customer_name}
                      customerEmail={j.customer_email}
                      firebaseUid={j.firebase_uid}
                      compact
                    />
                    <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                      <span className="text-muted-foreground">
                        {formatPageLabel(j.exit_page || j.entry_page)}
                      </span>
                      <Badge variant={j.converted ? "success" : "outline"}>
                        {j.journey_status}
                      </Badge>
                      <Badge variant="secondary" className="tabular-nums">
                        {j.total_events} interactions
                      </Badge>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {new Date(j.updated_at).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {headerJourney && (
        <Card>
          <CardContent className="py-4 px-5 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-2">
                <VisitorIdentity
                  visitorId={headerJourney.visitor_id}
                  customerName={customerName}
                  customerEmail={customerEmail}
                  firebaseUid={firebaseUid}
                />
                <CopyBadge label="Session ID" value={headerJourney.session_id} />
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Badge variant={headerJourney.converted ? "success" : "outline"}>
                  {headerJourney.journey_status}
                </Badge>
                <Badge variant="secondary" className="tabular-nums">
                  {formatDuration(headerJourney.session_duration)}
                </Badge>
                <Badge variant="secondary" className="tabular-nums">
                  {pagesViewedCount} pages
                </Badge>
                <Badge variant="secondary" className="tabular-nums">
                  {events.length} interactions
                </Badge>
              </div>
            </div>

            <div className="rounded-lg border border-primary/25 bg-primary/10 px-3.5 py-2.5 text-xs text-foreground flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary shrink-0" />
              <span>{insight}</span>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard label="Pages Viewed" value={pagesViewedCount} loading={loadingDetail} />
        <KpiCard
          label="Total Time"
          value={formatDuration(headerJourney?.session_duration ?? 0)}
          loading={loadingDetail}
        />
        <KpiCard label="Products Viewed" value={productsViewedCount} loading={loadingDetail} />
        <KpiCard label="Added to Cart" value={addedToCartCount} highlight loading={loadingDetail} />
        <KpiCard
          label="Checkout"
          value={purchased ? "Completed" : checkoutStarted ? "Started" : "No"}
          loading={loadingDetail}
        />
        <KpiCard label="Last Page" value={lastPageVisited} loading={loadingDetail} />
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Customer Journey Flow</CardTitle>
            <CardDescription>
              Readable step-by-step path built from recorded session events.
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
                onClick={() => setReplayIndex((prev) => Math.min(events.length - 1, prev + 1))}
              >
                <SkipForward className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </CardHeader>

        <CardContent>
          {loadingDetail ? (
            <LoadingSkeleton rows={5} />
          ) : events.length === 0 ? (
            <EmptyState
              title="No journey events recorded"
              description="Select a journey above to inspect its step-by-step flow."
            />
          ) : (
            <div className="space-y-2">
              {events.slice(0, replayIndex + 1).map((evt, idx) => {
                const step = getReadableStep(evt);
                const StepIcon = step.icon;
                const productImage =
                  typeof evt.event_properties?.image_url === "string"
                    ? evt.event_properties.image_url
                    : typeof evt.event_properties?.product_image === "string"
                      ? evt.event_properties.product_image
                      : null;
                const isProductEvent =
                  evt.event_name === "product_viewed" ||
                  evt.event_name === "add_to_cart" ||
                  evt.event_name === "remove_from_cart";

                return (
                  <React.Fragment key={evt.event_id}>
                    <div
                      className={`rounded-xl border p-3.5 text-xs space-y-2 transition-colors ${
                        idx === replayIndex
                          ? "border-primary bg-primary/10"
                          : "border-border bg-muted/40"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                            <StepIcon className="h-3.5 w-3.5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-foreground">{step.title}</p>
                            <p className="text-xs text-muted-foreground truncate" title={step.subtitle}>
                              {step.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0 space-y-0.5">
                          <p className="text-muted-foreground tabular-nums">
                            {new Date(evt.occurred_at).toLocaleTimeString()}
                          </p>
                          {evt.time_spent_seconds !== null &&
                            evt.time_spent_seconds !== undefined && (
                              <p className="text-[11px] text-muted-foreground tabular-nums">
                                {formatDuration(evt.time_spent_seconds)} spent
                              </p>
                            )}
                        </div>
                      </div>

                      {isProductEvent && evt.product_name && (
                        <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-2.5">
                          {productImage ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={productImage}
                              alt={evt.product_name}
                              className="h-12 w-12 rounded-md object-cover border border-border shrink-0"
                            />
                          ) : (
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-border bg-muted">
                              <Package className="h-5 w-5 text-muted-foreground" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="font-medium text-foreground truncate">
                              {cleanText(evt.product_name)}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                              {evt.brand && <span>Brand: {cleanText(evt.brand)}</span>}
                              {evt.category && <span>Category: {cleanText(evt.category)}</span>}
                              {evt.quantity !== null && evt.quantity !== undefined && (
                                <span>Qty: {evt.quantity}</span>
                              )}
                            </div>
                          </div>
                          {evt.value !== null && evt.value !== undefined && (
                            <div className="text-right font-semibold text-primary tabular-nums shrink-0">
                              ₹{Number(evt.value).toLocaleString("en-IN")}
                            </div>
                          )}
                        </div>
                      )}

                      <details className="pt-1">
                        <summary className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
                          <ChevronDown className="h-3 w-3" />
                          Technical details
                        </summary>
                        <div className="mt-2 rounded border border-border bg-card p-2 text-[11px] font-mono text-muted-foreground space-y-1">
                          <div>event: {evt.event_name}</div>
                          <div>url: {evt.page_url ?? "—"}</div>
                          {evt.previous_page && <div>prev: {evt.previous_page}</div>}
                        </div>
                      </details>
                    </div>

                    {idx < replayIndex && (
                      <div className="flex justify-center py-0.5 text-muted-foreground/60">
                        <ArrowDown className="h-4 w-4" />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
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
