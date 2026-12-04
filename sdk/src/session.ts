export interface SessionContext {
  visitorId: string;
  sessionId: string;
}

export interface TrafficMetadata {
  referrer?: string;
  source?: string;
  medium?: string;
  campaign?: string;
  device_type: string;
  browser: string;
  operating_system: string;
}

const VISITOR_KEY = "bm_crm_visitor_id";
const SESSION_KEY = "bm_crm_session_id";
const SESSION_TS_KEY = "bm_crm_session_ts";
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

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
      const existing = window.localStorage.getItem(VISITOR_KEY);
      if (existing) return existing;
      const created = generateId("vis");
      window.localStorage.setItem(VISITOR_KEY, created);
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
      const existing = window.sessionStorage.getItem(SESSION_KEY);
      const lastTs = Number(window.sessionStorage.getItem(SESSION_TS_KEY) ?? 0);

      if (existing && now - lastTs < SESSION_TIMEOUT_MS) {
        window.sessionStorage.setItem(SESSION_TS_KEY, String(now));
        return { sessionId: existing, isNew: false };
      }

      const created = generateId("ses");
      window.sessionStorage.setItem(SESSION_KEY, created);
      window.sessionStorage.setItem(SESSION_TS_KEY, String(now));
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
    }
  } catch {
    // Ignore
  }
}

export function detectTrafficMetadata(): TrafficMetadata {
  if (typeof window === "undefined") {
    return { device_type: "unknown", browser: "unknown", operating_system: "unknown" };
  }

  const params = new URLSearchParams(window.location.search);
  const referrer = document.referrer || undefined;
  let source = params.get("utm_source") || undefined;
  let medium = params.get("utm_medium") || undefined;
  const campaign = params.get("utm_campaign") || undefined;

  if (!source && referrer) {
    try {
      const refHost = new URL(referrer).hostname.toLowerCase();
      if (refHost.includes("google.")) {
        source = "google";
        medium = medium || "organic";
      } else if (refHost.includes("facebook.") || refHost.includes("instagram.")) {
        source = "meta";
        medium = medium || "social";
      } else if (refHost !== window.location.hostname.toLowerCase()) {
        source = refHost;
        medium = medium || "referral";
      }
    } catch {
      // Ignore malformed referrer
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

  return {
    referrer,
    source,
    medium,
    campaign,
    device_type,
    browser,
    operating_system,
  };
}
