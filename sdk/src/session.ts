export interface SessionContext {
  visitorId: string;
  sessionId: string;
}

export interface TrafficMetadata {
  referrer?: string;
  landing_page?: string;
  source?: string;
  medium?: string;
  campaign?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  gclid?: string;
  gbraid?: string;
  wbraid?: string;
  fbclid?: string;
  device_type: string;
  browser: string;
  operating_system: string;
}

const VISITOR_KEY = "bm_crm_visitor_id";
const SESSION_KEY = "bm_crm_session_id";
const SESSION_TS_KEY = "bm_crm_session_ts";
const TRAFFIC_META_KEY = "bm_crm_traffic_meta";
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const VISITOR_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

function readCookie(name: string): string | null {
  try {
    if (typeof document === "undefined" || !document.cookie) return null;
    const prefix = `${encodeURIComponent(name)}=`;
    for (const part of document.cookie.split(";")) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        return decodeURIComponent(trimmed.slice(prefix.length));
      }
    }
  } catch {
    // Ignore cookie read errors
  }
  return null;
}

function writeCookie(name: string, value: string, maxAgeSec: number): void {
  try {
    if (typeof document === "undefined") return;
    document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSec}; SameSite=Lax`;
  } catch {
    // Ignore cookie write errors
  }
}

const AD_INFRA_HOSTS = [
  "safeframe.googlesyndication.com",
  "googlesyndication.com",
  "doubleclick.net",
  "googleadservices.com",
  "googletagmanager.com",
  "google-analytics.com",
  "ampproject.org",
  "adservice.google",
];

export function generateId(prefix = "bm"): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `${prefix}_${crypto.randomUUID()}`;
    }
  } catch {
    // Fallback below
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getOrCreateVisitorId(): string {
  try {
    if (typeof window !== "undefined") {
      const fromStorage = window.localStorage.getItem(VISITOR_KEY);
      const fromCookie = readCookie(VISITOR_KEY);
      const existing = fromStorage || fromCookie;
      if (existing) {
        if (!fromStorage) window.localStorage.setItem(VISITOR_KEY, existing);
        if (!fromCookie) writeCookie(VISITOR_KEY, existing, VISITOR_COOKIE_MAX_AGE);
        return existing;
      }
      const created = generateId("vis");
      window.localStorage.setItem(VISITOR_KEY, created);
      writeCookie(VISITOR_KEY, created, VISITOR_COOKIE_MAX_AGE);
      return created;
    }
  } catch {
    // Ignore storage errors
  }
  return generateId("vis");
}

export function getOrCreateSessionId(): { sessionId: string; isNew: boolean } {
  try {
    if (typeof window !== "undefined") {
      const now = Date.now();
      const existing =
        window.sessionStorage.getItem(SESSION_KEY) || window.localStorage.getItem(SESSION_KEY);
      const lastTs = Number(
        window.sessionStorage.getItem(SESSION_TS_KEY) ??
        window.localStorage.getItem(SESSION_TS_KEY) ??
        0
      );

      if (existing && now - lastTs < SESSION_TIMEOUT_MS) {
        window.sessionStorage.setItem(SESSION_KEY, existing);
        window.sessionStorage.setItem(SESSION_TS_KEY, String(now));
        window.localStorage.setItem(SESSION_KEY, existing);
        window.localStorage.setItem(SESSION_TS_KEY, String(now));
        return { sessionId: existing, isNew: false };
      }

      const created = generateId("ses");
      window.sessionStorage.setItem(SESSION_KEY, created);
      window.sessionStorage.setItem(SESSION_TS_KEY, String(now));
      window.localStorage.setItem(SESSION_KEY, created);
      window.localStorage.setItem(SESSION_TS_KEY, String(now));
      return { sessionId: created, isNew: true };
    }
  } catch {
    // Ignore storage errors
  }
  return { sessionId: generateId("ses"), isNew: true };
}

export function resetSessionStorage(): void {
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(SESSION_KEY);
      window.sessionStorage.removeItem(SESSION_TS_KEY);
      window.sessionStorage.removeItem(TRAFFIC_META_KEY);
      window.localStorage.removeItem(SESSION_KEY);
      window.localStorage.removeItem(SESSION_TS_KEY);
    }
  } catch {
    // Ignore
  }
}

function isSameSiteHost(refHost: string, currentHost: string): boolean {
  const normRef = refHost.replace(/^www\./, "").toLowerCase();
  const normCurr = currentHost.replace(/^www\./, "").toLowerCase();
  return Boolean(normRef && normCurr && (normRef === normCurr || normRef.endsWith(`.${normCurr}`)));
}

export function detectTrafficMetadata(): TrafficMetadata {
  if (typeof window === "undefined") {
    return { device_type: "unknown", browser: "unknown", operating_system: "unknown" };
  }

  const params = new URLSearchParams(window.location.search);
  const landing_page = window.location.pathname + window.location.search;
  const rawReferrer = document.referrer || undefined;

  const utm_source = params.get("utm_source") || undefined;
  const utm_medium = params.get("utm_medium") || undefined;
  const utm_campaign = params.get("utm_campaign") || undefined;
  const gclid = params.get("gclid") || undefined;
  const gbraid = params.get("gbraid") || undefined;
  const wbraid = params.get("wbraid") || undefined;
  const gadCampaignId = params.get("gad_campaignid") || undefined;
  const fbclid = params.get("fbclid") || undefined;

  const hasCurrentAttribution = Boolean(
    utm_source || utm_medium || utm_campaign || gclid || gbraid || wbraid || fbclid
  );

  // Preserve initial session attribution across in-session reloads/navigations unless new campaign params arrive
  if (!hasCurrentAttribution) {
    try {
      const cached = window.sessionStorage.getItem(TRAFFIC_META_KEY);
      if (cached) {
        return JSON.parse(cached) as TrafficMetadata;
      }
    } catch {
      // Ignore storage errors
    }
  }

  let referrer = rawReferrer;
  let refHost = "";
  if (rawReferrer) {
    try {
      refHost = new URL(rawReferrer).hostname.toLowerCase();
      if (isSameSiteHost(refHost, window.location.hostname)) {
        referrer = undefined;
        refHost = "";
      }
    } catch {
      referrer = undefined;
    }
  }

  let source = utm_source;
  let medium = utm_medium;
  const campaign = utm_campaign || gadCampaignId;

  if (!source) {
    if (gclid || gbraid || wbraid) {
      source = "google_ads";
      medium = medium || "cpc";
    } else if (fbclid) {
      if (refHost.includes("instagram.")) {
        source = "instagram";
      } else if (refHost.includes("facebook.") || refHost.includes("fb.")) {
        source = "facebook";
      } else {
        source = "meta_ads";
      }
      medium = medium || "paidsocial";
    } else if (refHost) {
      if (AD_INFRA_HOSTS.some((d) => refHost.includes(d))) {
        source = "other";
        medium = medium || "unclassified";
      } else if (refHost.includes("google.")) {
        source = "google";
        medium = medium || "organic";
      } else if (refHost.includes("bing.")) {
        source = "bing";
        medium = medium || "organic";
      } else if (refHost.includes("yahoo.")) {
        source = "yahoo";
        medium = medium || "organic";
      } else if (refHost.includes("duckduckgo.")) {
        source = "duckduckgo";
        medium = medium || "organic";
      } else if (refHost.includes("ecosia.") || refHost.includes("baidu.")) {
        source = refHost;
        medium = medium || "organic";
      } else if (refHost.includes("instagram.")) {
        source = "instagram";
        medium = medium || "social";
      } else if (refHost.includes("facebook.") || refHost.includes("fb.")) {
        source = "facebook";
        medium = medium || "social";
      } else if (refHost.includes("whatsapp.com") || refHost.includes("wa.me")) {
        source = "whatsapp";
        medium = medium || "social";
      } else {
        source = refHost;
        medium = medium || "referral";
      }
    }
  }

  if (!source) {
    source = "direct";
    medium = medium || "none";
  }

  const ua = navigator.userAgent || "";
  const device_type = /Mobi|Android|iPhone/i.test(ua)
    ? "mobile"
    : /iPad|Tablet/i.test(ua)
      ? "tablet"
      : "desktop";

  const browser = /Edg\//i.test(ua)
    ? "Edge"
    : /Chrome\//i.test(ua)
      ? "Chrome"
      : /Firefox\//i.test(ua)
        ? "Firefox"
        : /Safari\//i.test(ua)
          ? "Safari"
          : "Other";

  const operating_system = /Windows/i.test(ua)
    ? "Windows"
    : /Mac OS/i.test(ua)
      ? "macOS"
      : /Android/i.test(ua)
        ? "Android"
        : /iPhone|iPad|iOS/i.test(ua)
          ? "iOS"
          : /Linux/i.test(ua)
            ? "Linux"
            : "Other";

  const meta: TrafficMetadata = {
    referrer,
    landing_page,
    source,
    medium,
    campaign,
    utm_source,
    utm_medium,
    utm_campaign,
    gclid,
    gbraid,
    wbraid,
    fbclid,
    device_type,
    browser,
    operating_system,
  };

  try {
    window.sessionStorage.setItem(TRAFFIC_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage errors
  }

  return meta;
}
