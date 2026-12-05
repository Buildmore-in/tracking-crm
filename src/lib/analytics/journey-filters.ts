export type JourneyDateRange =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "90d"
  | "custom"
  | "all";

export type JourneyTypeFilter =
  | "all"
  | "product_page"
  | "category_page"
  | "add_to_cart"
  | "checkout_started"
  | "abandoned_checkout"
  | "converted"
  | "logged_in"
  | "anonymous";

const IST_OFFSET_MS = 330 * 60 * 1000;

function startOfIstDayUtcMs(date: Date): number {
  const istMs = date.getTime() + IST_OFFSET_MS;
  const istDate = new Date(istMs);
  const utcMidnightIst = Date.UTC(
    istDate.getUTCFullYear(),
    istDate.getUTCMonth(),
    istDate.getUTCDate(),
    0,
    0,
    0,
    0
  );
  return utcMidnightIst - IST_OFFSET_MS;
}

export function resolveDateWindow(params: {
  dateRange?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  now?: Date;
}): { startIso: string | null; endIso: string | null } {
  const range = (params.dateRange ?? "30d") as JourneyDateRange;
  const now = params.now ?? new Date();
  const todayStartMs = startOfIstDayUtcMs(now);
  const dayMs = 86_400_000;

  switch (range) {
    case "today":
      return {
        startIso: new Date(todayStartMs).toISOString(),
        endIso: new Date(todayStartMs + dayMs - 1).toISOString(),
      };
    case "yesterday":
      return {
        startIso: new Date(todayStartMs - dayMs).toISOString(),
        endIso: new Date(todayStartMs - 1).toISOString(),
      };
    case "7d":
      return {
        startIso: new Date(todayStartMs - 6 * dayMs).toISOString(),
        endIso: new Date(todayStartMs + dayMs - 1).toISOString(),
      };
    case "30d":
      return {
        startIso: new Date(todayStartMs - 29 * dayMs).toISOString(),
        endIso: new Date(todayStartMs + dayMs - 1).toISOString(),
      };
    case "90d":
      return {
        startIso: new Date(todayStartMs - 89 * dayMs).toISOString(),
        endIso: new Date(todayStartMs + dayMs - 1).toISOString(),
      };
    case "custom": {
      let startIso: string | null = null;
      let endIso: string | null = null;
      if (params.startDate && /^\d{4}-\d{2}-\d{2}$/.test(params.startDate)) {
        const [y, m, d] = params.startDate.split("-").map(Number);
        startIso = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0) - IST_OFFSET_MS).toISOString();
      }
      if (params.endDate && /^\d{4}-\d{2}-\d{2}$/.test(params.endDate)) {
        const [y, m, d] = params.endDate.split("-").map(Number);
        endIso = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) - IST_OFFSET_MS).toISOString();
      }
      return { startIso, endIso };
    }
    case "all":
    default:
      return { startIso: null, endIso: null };
  }
}

export function normalizePathOnly(rawUrl: string | null | undefined): string {
  if (!rawUrl) return "/";
  const trimmed = rawUrl.trim();
  if (!trimmed) return "/";
  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      return new URL(trimmed).pathname || "/";
    }
  } catch {
    // Fallback below
  }
  const path = trimmed.split("?")[0]?.split("#")[0] || "/";
  return path.startsWith("/") ? path : `/${path}`;
}

export function matchesSinglePageCategory(pageUrl: string, filterKey: string): boolean {
  const path = normalizePathOnly(pageUrl).toLowerCase();
  switch (filterKey) {
    case "all":
      return true;
    case "home":
      return path === "/" || path === "";
    case "product":
      return path.startsWith("/p/");
    case "category":
      return path.startsWith("/c/") || path === "/categories";
    case "cart":
      return path.startsWith("/cart");
    case "checkout":
      return path.startsWith("/checkout");
    default:
      return path === normalizePathOnly(filterKey).toLowerCase();
  }
}

export function matchesPageFilter(
  visitedPages: string[],
  selectedFilters: string[]
): boolean {
  const active = selectedFilters.filter((f) => f && f !== "all");
  if (active.length === 0) return true;
  return visitedPages.some((url) =>
    active.some((filterKey) => matchesSinglePageCategory(url, filterKey))
  );
}

export function matchesJourneyType(
  ctx: {
    journey_status: string;
    converted: boolean;
    customer_id: string | null;
    firebase_uid?: string | null;
    eventNames: Set<string>;
    visitedPages: string[];
    checkoutStatus?: string | null;
    lastActivityAt?: string | null;
    abandonmentCutoffIso?: string;
  },
  journeyType: JourneyTypeFilter | string
): boolean {
  switch (journeyType) {
    case "all":
      return true;
    case "product_page":
      return (
        ctx.eventNames.has("product_viewed") ||
        ctx.visitedPages.some((p) => matchesSinglePageCategory(p, "product"))
      );
    case "category_page":
      return (
        ctx.eventNames.has("category_viewed") ||
        ctx.eventNames.has("category_selected") ||
        ctx.visitedPages.some((p) => matchesSinglePageCategory(p, "category"))
      );
    case "add_to_cart":
      return ctx.eventNames.has("add_to_cart");
    case "checkout_started":
      return (
        ctx.journey_status === "checkout_started" ||
        ctx.eventNames.has("checkout_started") ||
        Boolean(ctx.checkoutStatus)
      );
    case "abandoned_checkout":
      return (
        !ctx.converted &&
        (ctx.checkoutStatus === "abandoned" ||
          ((ctx.checkoutStatus === "in_progress" || ctx.checkoutStatus === "payment_attempted") &&
            Boolean(ctx.abandonmentCutoffIso && ctx.lastActivityAt && ctx.lastActivityAt < ctx.abandonmentCutoffIso)))
      );
    case "converted":
      return Boolean(ctx.converted) || ctx.journey_status === "purchased";
    case "logged_in":
      return Boolean(ctx.customer_id || ctx.firebase_uid);
    case "anonymous":
      return !ctx.customer_id && !ctx.firebase_uid;
    default:
      return true;
  }
}

export function matchesSearchQuery(
  record: {
    visitor_id: string;
    session_id: string;
    customer_id?: string | null;
    firebase_uid?: string | null;
    customer_name?: string | null;
    customer_email?: string | null;
    customer_phone?: string | null;
  },
  query: string
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    record.visitor_id.toLowerCase().includes(q) ||
    record.session_id.toLowerCase().includes(q) ||
    (record.customer_id ?? "").toLowerCase().includes(q) ||
    (record.firebase_uid ?? "").toLowerCase().includes(q) ||
    (record.customer_name ?? "").toLowerCase().includes(q) ||
    (record.customer_email ?? "").toLowerCase().includes(q) ||
    (record.customer_phone ?? "").toLowerCase().includes(q)
  );
}
